from __future__ import annotations

from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.services.pipeline import TelemetryPipeline


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_factorypulse.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)

    test_pipeline = TelemetryPipeline()
    db = TestingSessionLocal()
    try:
        test_pipeline.seed_initial_data(db, history_points=40)
    finally:
        db.close()

    # Override module pipeline and get_db dependency
    from app.routers import machines as machines_router
    from app.routers import operations as operations_router
    from app import main as main_module

    orig_pipelines = (machines_router.pipeline, operations_router.pipeline, main_module.pipeline)
    machines_router.pipeline = test_pipeline
    operations_router.pipeline = test_pipeline
    main_module.pipeline = test_pipeline

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.state.testing = True
    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c

    app.dependency_overrides.clear()
    app.state.testing = False
    machines_router.pipeline, operations_router.pipeline, main_module.pipeline = orig_pipelines


def test_health_and_seeded_five_machines(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["simulation_mode"] is True

    machines_res = client.get("/api/machines")
    assert machines_res.status_code == 200
    machines = machines_res.json()
    assert len(machines) == 5
    types = {m["machine_type"] for m in machines}
    assert types == {
        "cnc_machine",
        "industrial_pump",
        "electric_motor",
        "conveyor_system",
        "air_compressor",
    }
    for m in machines:
        assert m["is_simulated"] is True
        assert 60.0 <= m["health_score"] <= 100.0
        assert m["latest_reading"] is not None


def test_critical_demo_anomaly_workflow_end_to_end(client: TestClient):
    machines = client.get("/api/machines").json()
    cnc = next(m for m in machines if m["code"] == "CNC-01")
    initial_health = cnc["health_score"]

    # Trigger bearing_wear scenario -> telemetry -> anomaly -> DB event -> health update -> alert -> maintenance
    trigger_res = client.post(
        "/api/simulator/trigger-anomaly",
        json={
            "machine_id": cnc["id"],
            "scenario": "bearing_wear",
            "intensity": 1.8,
            "emit_immediate_reading": True,
        },
    )
    assert trigger_res.status_code == 200
    payload = trigger_res.json()
    pr = payload["pipeline_result"]
    assert pr is not None
    assert pr["reading"]["is_anomaly"] is True
    assert pr["anomaly_event"] is not None
    assert pr["anomaly_event"]["severity"] in ("warning", "critical")
    assert pr["alert"] is not None
    assert pr["maintenance_task"] is not None
    assert pr["maintenance_task"]["recommended_by_system"] is True
    assert pr["health_score"] < initial_health

    # Verify persistence via REST endpoints
    anomalies = client.get(f"/api/anomalies?machine_id={cnc['id']}").json()
    assert len(anomalies) >= 1
    assert anomalies[0]["combined_score"] >= 45.0
    assert len(anomalies[0]["contributing_sensors"]) >= 1

    alerts = client.get(f"/api/alerts?machine_id={cnc['id']}&status=active").json()
    assert len(alerts) >= 1
    alert_id = alerts[0]["id"]

    # Acknowledge and resolve alert
    ack_res = client.post(
        f"/api/alerts/{alert_id}/acknowledge",
        json={"acknowledged_by": "QA Engineer"},
    )
    assert ack_res.status_code == 200
    assert ack_res.json()["status"] == "acknowledged"

    resolve_res = client.post(
        f"/api/alerts/{alert_id}/resolve",
        json={"resolution_note": "Bearing inspected", "reset_scenario_to_normal": True},
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "resolved"


def test_maintenance_crud_and_analytics_csv_export(client: TestClient):
    machines = client.get("/api/machines").json()
    pump = next(m for m in machines if m["code"] == "PMP-02")

    due = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    create_res = client.post(
        "/api/maintenance",
        json={
            "machine_id": pump["id"],
            "title": "Replace mechanical shaft seal",
            "description": "Preventive replacement ahead of Q4 run.",
            "priority": "high",
            "due_date": due,
            "assigned_to": "Reliability Lead",
        },
    )
    assert create_res.status_code == 201
    task = create_res.json()
    assert task["status"] == "open"

    patch_res = client.patch(
        f"/api/maintenance/{task['id']}",
        json={"status": "completed"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "completed"
    assert patch_res.json()["completed_at"] is not None

    comp_res = client.get("/api/analytics/comparison?window=30")
    assert comp_res.status_code == 200
    comp = comp_res.json()
    assert len(comp["machines"]) == 5
    assert len(comp["energy_timeline"]) > 0

    csv_res = client.get("/api/analytics/export.csv?limit=50")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    lines = csv_res.text.strip().splitlines()
    assert len(lines) >= 10
    assert "machine_code" in lines[0]
