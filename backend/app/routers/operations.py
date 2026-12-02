from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Alert, AnomalyEvent, Machine, MaintenanceTask, TelemetryReading
from app.schemas import (
    AlertAcknowledgeRequest,
    AlertOut,
    AlertResolveRequest,
    AnomalyEventOut,
    MaintenanceTaskCreate,
    MaintenanceTaskOut,
    MaintenanceTaskUpdate,
)
from app.services.pipeline import pipeline
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["operations-analytics"])


def _machine_lookup(db: Session) -> dict[int, Machine]:
    return {m.id: m for m in db.scalars(select(Machine)).all()}


@router.get("/dashboard/summary")
def get_dashboard_summary(db: Session = Depends(get_db)):
    machines = db.scalars(select(Machine).order_by(Machine.id)).all()
    active_alerts = db.scalars(
        select(Alert)
        .where(Alert.status.in_(["active", "acknowledged"]))
        .order_by(desc(Alert.created_at))
    ).all()
    recent_anomalies = db.scalars(
        select(AnomalyEvent).order_by(desc(AnomalyEvent.timestamp)).limit(8)
    ).all()
    open_tasks = db.scalars(
        select(MaintenanceTask)
        .where(MaintenanceTask.status.in_(["open", "in_progress"]))
        .order_by(MaintenanceTask.due_date)
    ).all()

    machine_map = {m.id: m for m in machines}
    total_machines = len(machines)
    avg_health = round(sum(m.health_score for m in machines) / total_machines, 1) if total_machines else 0.0
    total_power_kw = 0.0
    running_count = 0

    machine_cards = []
    for m in machines:
        latest = db.scalars(
            select(TelemetryReading)
            .where(TelemetryReading.machine_id == m.id)
            .order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
            .limit(1)
        ).first()
        if latest:
            total_power_kw += latest.power_kw
        if m.status == "running":
            running_count += 1
        machine_cards.append(
            {
                "id": m.id,
                "code": m.code,
                "name": m.name,
                "machine_type": m.machine_type,
                "location": m.location,
                "status": m.status,
                "health_score": m.health_score,
                "risk_category": m.risk_category,
                "active_scenario": m.active_scenario,
                "latest_reading": {
                    "temperature": latest.temperature,
                    "vibration": latest.vibration,
                    "rpm": latest.rpm,
                    "power_kw": latest.power_kw,
                    "pressure_bar": latest.pressure_bar,
                    "anomaly_score": latest.anomaly_score,
                    "timestamp": latest.timestamp.isoformat(),
                }
                if latest
                else None,
            }
        )

    health_distribution = {
        "optimal": sum(1 for m in machines if m.health_score >= 85),
        "elevated": sum(1 for m in machines if 65 <= m.health_score < 85),
        "high_risk": sum(1 for m in machines if 40 <= m.health_score < 65),
        "critical": sum(1 for m in machines if m.health_score < 40),
    }

    return {
        "simulated_notice": "All telemetry, fault scenarios, and predictions are simulated.",
        "simulation_running": pipeline.simulation_running,
        "kpis": {
            "total_machines": total_machines,
            "running_machines": running_count,
            "fleet_health_avg": avg_health,
            "active_alerts_count": sum(1 for a in active_alerts if a.status == "active"),
            "acknowledged_alerts_count": sum(1 for a in active_alerts if a.status == "acknowledged"),
            "open_maintenance_count": len(open_tasks),
            "total_power_kw": round(total_power_kw, 1),
        },
        "health_distribution": health_distribution,
        "machines": machine_cards,
        "active_alerts": [
            {
                "id": a.id,
                "machine_id": a.machine_id,
                "machine_code": machine_map[a.machine_id].code if a.machine_id in machine_map else "",
                "machine_name": machine_map[a.machine_id].name if a.machine_id in machine_map else "",
                "severity": a.severity,
                "title": a.title,
                "message": a.message,
                "status": a.status,
                "created_at": a.created_at.isoformat(),
            }
            for a in active_alerts[:8]
        ],
        "recent_anomalies": [
            {
                "id": e.id,
                "machine_id": e.machine_id,
                "machine_code": machine_map[e.machine_id].code if e.machine_id in machine_map else "",
                "severity": e.severity,
                "combined_score": e.combined_score,
                "explanation": e.explanation,
                "timestamp": e.timestamp.isoformat(),
            }
            for e in recent_anomalies
        ],
        "maintenance_priorities": [
            {
                "id": t.id,
                "machine_id": t.machine_id,
                "machine_code": machine_map[t.machine_id].code if t.machine_id in machine_map else "",
                "title": t.title,
                "priority": t.priority,
                "status": t.status,
                "due_date": t.due_date.isoformat(),
                "recommended_by_system": t.recommended_by_system,
            }
            for t in open_tasks[:6]
        ],
    }


@router.get("/anomalies", response_model=list[AnomalyEventOut])
def list_anomalies(
    machine_id: int | None = None,
    severity: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    stmt = select(AnomalyEvent).order_by(desc(AnomalyEvent.timestamp))
    if machine_id is not None:
        stmt = stmt.where(AnomalyEvent.machine_id == machine_id)
    if severity is not None:
        stmt = stmt.where(AnomalyEvent.severity == severity)
    events = db.scalars(stmt.limit(limit)).all()
    machines = _machine_lookup(db)
    out = []
    for e in events:
        item = AnomalyEventOut.model_validate(e)
        if e.machine_id in machines:
            item.machine_code = machines[e.machine_id].code
            item.machine_name = machines[e.machine_id].name
        out.append(item)
    return out


@router.get("/alerts", response_model=list[AlertOut])
def list_alerts(
    status: str | None = None,
    severity: str | None = None,
    machine_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=300),
    db: Session = Depends(get_db),
):
    stmt = select(Alert).order_by(desc(Alert.created_at))
    if status is not None and status != "all":
        stmt = stmt.where(Alert.status == status)
    if severity is not None and severity != "all":
        stmt = stmt.where(Alert.severity == severity)
    if machine_id is not None:
        stmt = stmt.where(Alert.machine_id == machine_id)
    alerts = db.scalars(stmt.limit(limit)).all()
    machines = _machine_lookup(db)
    out = []
    for a in alerts:
        item = AlertOut.model_validate(a)
        if a.machine_id in machines:
            item.machine_code = machines[a.machine_id].code
            item.machine_name = machines[a.machine_id].name
        out.append(item)
    return out


@router.post("/alerts/{alert_id}/acknowledge", response_model=AlertOut)
async def acknowledge_alert(
    alert_id: int,
    payload: AlertAcknowledgeRequest | None = None,
    db: Session = Depends(get_db),
):
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.status == "resolved":
        raise HTTPException(status_code=400, detail="Alert already resolved")

    alert.status = "acknowledged"
    alert.acknowledged_at = datetime.now(timezone.utc)
    alert.acknowledged_by = payload.acknowledged_by if payload else "Plant Operator"
    db.commit()
    db.refresh(alert)

    machine = db.get(Machine, alert.machine_id)
    out = AlertOut.model_validate(alert)
    if machine:
        out.machine_code = machine.code
        out.machine_name = machine.name
    await ws_manager.broadcast({"type": "alert_updated", "alert": out.model_dump(mode="json")})
    return out


@router.post("/alerts/{alert_id}/resolve", response_model=AlertOut)
async def resolve_alert(
    alert_id: int,
    payload: AlertResolveRequest | None = None,
    db: Session = Depends(get_db),
):
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    alert.status = "resolved"
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_note = payload.resolution_note if payload else "Resolved by operator"
    if not alert.acknowledged_at:
        alert.acknowledged_at = alert.resolved_at
        alert.acknowledged_by = "Plant Operator"

    machine = db.get(Machine, alert.machine_id)
    if machine and (payload is None or payload.reset_scenario_to_normal):
        machine.active_scenario = "normal"
        machine.scenario_intensity = 1.0
        # Check if any unresolved alerts remain on this machine
        remaining = db.scalars(
            select(Alert).where(
                Alert.machine_id == machine.id,
                Alert.id != alert.id,
                Alert.status.in_(["active", "acknowledged"]),
            )
        ).first()
        if not remaining and machine.status in ("warning", "critical"):
            machine.status = "running"

    db.commit()
    db.refresh(alert)

    out = AlertOut.model_validate(alert)
    if machine:
        out.machine_code = machine.code
        out.machine_name = machine.name
    await ws_manager.broadcast({"type": "alert_updated", "alert": out.model_dump(mode="json")})
    return out


@router.get("/maintenance", response_model=list[MaintenanceTaskOut])
def list_maintenance_tasks(
    status: str | None = None,
    priority: str | None = None,
    machine_id: int | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(MaintenanceTask).order_by(MaintenanceTask.due_date)
    if status is not None and status != "all":
        stmt = stmt.where(MaintenanceTask.status == status)
    if priority is not None and priority != "all":
        stmt = stmt.where(MaintenanceTask.priority == priority)
    if machine_id is not None:
        stmt = stmt.where(MaintenanceTask.machine_id == machine_id)
    tasks = db.scalars(stmt).all()
    machines = _machine_lookup(db)
    out = []
    for t in tasks:
        item = MaintenanceTaskOut.model_validate(t)
        if t.machine_id in machines:
            item.machine_code = machines[t.machine_id].code
            item.machine_name = machines[t.machine_id].name
        out.append(item)
    return out


@router.post("/maintenance", response_model=MaintenanceTaskOut, status_code=201)
async def create_maintenance_task(payload: MaintenanceTaskCreate, db: Session = Depends(get_db)):
    machine = db.get(Machine, payload.machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")

    task = MaintenanceTask(
        machine_id=payload.machine_id,
        alert_id=payload.alert_id,
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        status="open",
        due_date=payload.due_date,
        recommended_by_system=False,
        assigned_to=payload.assigned_to,
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    out = MaintenanceTaskOut.model_validate(task)
    out.machine_code = machine.code
    out.machine_name = machine.name
    await ws_manager.broadcast({"type": "maintenance_updated", "task": out.model_dump(mode="json")})
    return out


@router.patch("/maintenance/{task_id}", response_model=MaintenanceTaskOut)
async def update_maintenance_task(
    task_id: int, payload: MaintenanceTaskUpdate, db: Session = Depends(get_db)
):
    task = db.get(MaintenanceTask, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Maintenance task not found")

    if payload.status is not None:
        task.status = payload.status
        if payload.status == "completed":
            task.completed_at = datetime.now(timezone.utc)
        else:
            task.completed_at = None
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.due_date is not None:
        task.due_date = payload.due_date
    if payload.assigned_to is not None:
        task.assigned_to = payload.assigned_to
    if payload.description is not None:
        task.description = payload.description
    task.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)

    machine = db.get(Machine, task.machine_id)
    out = MaintenanceTaskOut.model_validate(task)
    if machine:
        out.machine_code = machine.code
        out.machine_name = machine.name
    await ws_manager.broadcast({"type": "maintenance_updated", "task": out.model_dump(mode="json")})
    return out


@router.delete("/maintenance/{task_id}", status_code=204)
def delete_maintenance_task(task_id: int, db: Session = Depends(get_db)):
    task = db.get(MaintenanceTask, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="Maintenance task not found")
    db.delete(task)
    db.commit()
    return None


@router.get("/analytics/comparison")
def get_analytics_comparison(
    window: int = Query(default=60, ge=10, le=300),
    db: Session = Depends(get_db),
):
    machines = db.scalars(select(Machine).order_by(Machine.id)).all()
    comparison = []
    energy_series_map: dict[str, dict[str, float | str]] = {}

    for m in machines:
        readings = db.scalars(
            select(TelemetryReading)
            .where(TelemetryReading.machine_id == m.id)
            .order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
            .limit(window)
        ).all()
        readings_asc = list(reversed(readings))
        anomaly_count = db.scalar(
            select(func.count(AnomalyEvent.id)).where(AnomalyEvent.machine_id == m.id)
        ) or 0

        if readings_asc:
            avg_temp = round(sum(r.temperature for r in readings_asc) / len(readings_asc), 2)
            avg_vib = round(sum(r.vibration for r in readings_asc) / len(readings_asc), 2)
            avg_power = round(sum(r.power_kw for r in readings_asc) / len(readings_asc), 2)
            peak_power = round(max(r.power_kw for r in readings_asc), 2)
            avg_pressure = round(sum(r.pressure_bar for r in readings_asc) / len(readings_asc), 2)
            # Approximate energy kWh over sample window assuming 1-min equivalent per historical interval
            est_kwh = round(avg_power * (len(readings_asc) / 60.0), 2)
        else:
            avg_temp = avg_vib = avg_power = peak_power = avg_pressure = est_kwh = 0.0

        comparison.append(
            {
                "machine_id": m.id,
                "code": m.code,
                "name": m.name,
                "machine_type": m.machine_type,
                "health_score": m.health_score,
                "status": m.status,
                "avg_temperature": avg_temp,
                "avg_vibration": avg_vib,
                "avg_power_kw": avg_power,
                "peak_power_kw": peak_power,
                "avg_pressure_bar": avg_pressure,
                "estimated_kwh": est_kwh,
                "anomaly_count": int(anomaly_count),
            }
        )

        # Build aligned bucketed energy timeline (last 24 points)
        tail = readings_asc[-24:]
        for idx, r in enumerate(tail):
            bucket_key = f"T-{len(tail) - idx}"
            if bucket_key not in energy_series_map:
                energy_series_map[bucket_key] = {
                    "bucket": r.timestamp.strftime("%H:%M:%S"),
                    "total_kw": 0.0,
                }
            energy_series_map[bucket_key][m.code] = round(r.power_kw, 2)
            energy_series_map[bucket_key]["total_kw"] = round(
                float(energy_series_map[bucket_key]["total_kw"]) + r.power_kw, 2
            )

    return {
        "machines": comparison,
        "energy_timeline": list(energy_series_map.values()),
    }


@router.get("/analytics/export.csv")
def export_telemetry_csv(
    machine_id: int | None = None,
    limit: int = Query(default=500, ge=10, le=5000),
    db: Session = Depends(get_db),
):
    machines = _machine_lookup(db)
    stmt = select(TelemetryReading).order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
    if machine_id is not None:
        stmt = stmt.where(TelemetryReading.machine_id == machine_id)
    rows = db.scalars(stmt.limit(limit)).all()

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "reading_id",
            "machine_code",
            "machine_name",
            "timestamp",
            "temperature_c",
            "vibration_mm_s",
            "rpm",
            "power_kw",
            "pressure_bar",
            "anomaly_score",
            "is_anomaly",
            "scenario_tag",
            "is_simulated",
        ]
    )
    for r in reversed(rows):
        m = machines.get(r.machine_id)
        writer.writerow(
            [
                r.id,
                m.code if m else r.machine_id,
                m.name if m else "",
                r.timestamp.isoformat(),
                r.temperature,
                r.vibration,
                r.rpm,
                r.power_kw,
                r.pressure_bar,
                r.anomaly_score,
                r.is_anomaly,
                r.scenario_tag,
                r.is_simulated,
            ]
        )

    buffer.seek(0)
    filename = f"factorypulse-telemetry-{'all' if machine_id is None else machine_id}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
