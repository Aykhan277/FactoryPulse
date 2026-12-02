from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models import Alert, AnomalyEvent, Machine, MaintenanceTask, TelemetryReading
from app.services.anomaly_detector import AnomalyDetector
from app.services.health_scorer import calculate_health_score
from app.services.simulator import MACHINE_DEFINITIONS, SensorSimulator
from app.services.ws_manager import build_maintenance_recommendation


class TelemetryPipeline:
    """
    Executes the full FactoryPulse critical workflow:
      telemetry ingestion -> anomaly detection -> database event ->
      health score recalculation -> alert generation -> maintenance recommendation
    """

    def __init__(self) -> None:
        self.simulator = SensorSimulator(seed=42)
        self.detector = AnomalyDetector()
        self.simulation_running = True

    def seed_initial_data(self, db: Session, history_points: int = 120) -> None:
        existing = db.scalars(select(Machine)).all()
        if existing:
            # Ensure Isolation Forest models are fitted on nominal history
            for machine in existing:
                nominal_rows = db.scalars(
                    select(TelemetryReading)
                    .where(
                        TelemetryReading.machine_id == machine.id,
                        TelemetryReading.is_anomaly.is_(False),
                    )
                    .order_by(desc(TelemetryReading.timestamp))
                    .limit(150)
                ).all()
                if nominal_rows:
                    self.detector.fit_machine_model(
                        machine.id,
                        [
                            {
                                "temperature": r.temperature,
                                "vibration": r.vibration,
                                "rpm": r.rpm,
                                "power_kw": r.power_kw,
                                "pressure_bar": r.pressure_bar,
                            }
                            for r in nominal_rows
                        ],
                    )
                else:
                    self.detector.ensure_model(machine.id, machine.baseline_profile)
            return

        created_machines: list[Machine] = []
        for idx, definition in enumerate(MACHINE_DEFINITIONS):
            machine = Machine(
                code=definition["code"],
                name=definition["name"],
                machine_type=definition["machine_type"],
                location=definition["location"],
                manufacturer=definition["manufacturer"],
                status="running",
                health_score=97.0,
                risk_category="low",
                baseline_profile=definition["baseline_profile"],
                active_scenario="normal",
                scenario_intensity=1.0,
                is_simulated=True,
            )
            db.add(machine)
            db.flush()

            history = self.simulator.generate_nominal_history(
                baseline_profile=machine.baseline_profile,
                count=history_points,
                interval_seconds=60,
                machine_index=idx,
            )
            readings_to_add = [
                TelemetryReading(
                    machine_id=machine.id,
                    timestamp=row["timestamp"],
                    temperature=row["temperature"],
                    vibration=row["vibration"],
                    rpm=row["rpm"],
                    power_kw=row["power_kw"],
                    pressure_bar=row["pressure_bar"],
                    anomaly_score=8.0,
                    is_anomaly=False,
                    scenario_tag="normal",
                    is_simulated=True,
                )
                for row in history
            ]
            db.add_all(readings_to_add)
            db.flush()
            self.detector.fit_machine_model(machine.id, history)

            latest = history[-1]
            health = calculate_health_score(
                latest_reading=latest,
                baseline_profile=machine.baseline_profile,
                recent_readings=history[-15:],
                recent_anomalies=[],
                active_alerts=[],
            )
            machine.health_score = health["score"]
            machine.risk_category = health["risk_category"]
            machine.health_factors = health
            created_machines.append(machine)

        # Seed one baseline scheduled preventive maintenance task so the board has initial context
        if created_machines:
            now = datetime.now(timezone.utc)
            db.add(
                MaintenanceTask(
                    machine_id=created_machines[0].id,
                    title=f"Scheduled coolant filter check ({created_machines[0].code})",
                    description="Routine 500-hour preventive inspection of spindle coolant filtration.",
                    priority="low",
                    status="open",
                    due_date=now + timedelta(days=3),
                    recommended_by_system=False,
                    assigned_to="Day Shift Maintenance",
                )
            )
        db.commit()

    def process_telemetry(
        self,
        db: Session,
        machine: Machine,
        reading_payload: dict[str, Any],
        force_alert_on_anomaly: bool = False,
    ) -> dict[str, Any]:
        # 1. Persist incoming TelemetryReading
        ts = reading_payload.get("timestamp") or datetime.now(timezone.utc)
        reading = TelemetryReading(
            machine_id=machine.id,
            timestamp=ts,
            temperature=float(reading_payload["temperature"]),
            vibration=float(reading_payload["vibration"]),
            rpm=float(reading_payload["rpm"]),
            power_kw=float(reading_payload["power_kw"]),
            pressure_bar=float(reading_payload["pressure_bar"]),
            scenario_tag=str(reading_payload.get("scenario_tag", machine.active_scenario)),
            is_simulated=bool(reading_payload.get("is_simulated", True)),
        )
        db.add(reading)
        db.flush()

        # Fetch recent readings for context
        recent_db_readings = db.scalars(
            select(TelemetryReading)
            .where(TelemetryReading.machine_id == machine.id)
            .order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
            .limit(20)
        ).all()
        recent_rows = [
            {
                "temperature": r.temperature,
                "vibration": r.vibration,
                "rpm": r.rpm,
                "power_kw": r.power_kw,
                "pressure_bar": r.pressure_bar,
            }
            for r in reversed(recent_db_readings)
        ]

        # 2. Run dual-layer anomaly detection
        evaluation = self.detector.evaluate(
            machine_id=machine.id,
            reading={
                "temperature": reading.temperature,
                "vibration": reading.vibration,
                "rpm": reading.rpm,
                "power_kw": reading.power_kw,
                "pressure_bar": reading.pressure_bar,
            },
            baseline_profile=machine.baseline_profile,
            recent_rows=recent_rows,
        )
        reading.anomaly_score = evaluation.combined_score
        reading.is_anomaly = evaluation.is_anomaly

        created_event: AnomalyEvent | None = None
        created_alert: Alert | None = None
        created_task: MaintenanceTask | None = None

        # 3. Persist AnomalyEvent + generate Alert + Maintenance Recommendation if anomalous
        if evaluation.is_anomaly:
            created_event = AnomalyEvent(
                machine_id=machine.id,
                telemetry_id=reading.id,
                timestamp=ts,
                statistical_score=evaluation.statistical_score,
                isolation_forest_score=evaluation.isolation_forest_score,
                combined_score=evaluation.combined_score,
                severity=evaluation.severity,
                explanation=evaluation.explanation,
                contributing_sensors=evaluation.contributing_sensors,
                detection_methods=evaluation.detection_methods,
            )
            db.add(created_event)
            db.flush()

            # Check existing unresolved alerts for this machine to avoid alert storms
            existing_unresolved_alert = db.scalars(
                select(Alert)
                .where(
                    Alert.machine_id == machine.id,
                    Alert.status.in_(["active", "acknowledged"]),
                )
                .order_by(desc(Alert.created_at))
                .limit(1)
            ).first()

            should_create_alert = (
                existing_unresolved_alert is None
                or force_alert_on_anomaly
                or (
                    existing_unresolved_alert.severity == "warning"
                    and evaluation.severity == "critical"
                )
            )
            if should_create_alert:
                # If escalating from active warning, keep history clean or create new critical alert
                alert_title = (
                    f"{evaluation.severity.upper()}: {machine.code} anomaly detected "
                    f"(score {evaluation.combined_score:.0f}/100)"
                )
                created_alert = Alert(
                    machine_id=machine.id,
                    anomaly_event_id=created_event.id,
                    severity=evaluation.severity,
                    title=alert_title,
                    message=evaluation.explanation,
                    status="active",
                    created_at=ts,
                )
                db.add(created_alert)
                db.flush()

                # Generate recommended MaintenanceTask if no open system-recommended task exists for this machine
                existing_open_task = db.scalars(
                    select(MaintenanceTask)
                    .where(
                        MaintenanceTask.machine_id == machine.id,
                        MaintenanceTask.status.in_(["open", "in_progress"]),
                        MaintenanceTask.recommended_by_system.is_(True),
                    )
                    .limit(1)
                ).first()

                if existing_open_task is None:
                    rec = build_maintenance_recommendation(
                        machine_name=machine.name,
                        machine_code=machine.code,
                        severity=evaluation.severity,
                        scenario=reading.scenario_tag,
                        contributing_sensors=evaluation.contributing_sensors,
                    )
                    created_task = MaintenanceTask(
                        machine_id=machine.id,
                        alert_id=created_alert.id,
                        title=rec["title"],
                        description=rec["description"],
                        priority=rec["priority"],
                        status="open",
                        due_date=rec["due_date"],
                        recommended_by_system=True,
                        assigned_to="Reliability Team",
                    )
                    db.add(created_task)
                    db.flush()
                elif evaluation.severity == "critical" and existing_open_task.priority != "urgent":
                    existing_open_task.priority = "urgent"

        # 4. Recalculate transparent 0-100 health score
        recent_events = db.scalars(
            select(AnomalyEvent)
            .where(AnomalyEvent.machine_id == machine.id)
            .order_by(desc(AnomalyEvent.timestamp))
            .limit(12)
        ).all()
        recent_alerts = db.scalars(
            select(Alert).where(
                Alert.machine_id == machine.id,
                Alert.status.in_(["active", "acknowledged"]),
            )
        ).all()

        health = calculate_health_score(
            latest_reading={
                "temperature": reading.temperature,
                "vibration": reading.vibration,
                "rpm": reading.rpm,
                "power_kw": reading.power_kw,
                "pressure_bar": reading.pressure_bar,
            },
            baseline_profile=machine.baseline_profile,
            recent_readings=recent_rows,
            recent_anomalies=[
                {"severity": e.severity, "timestamp": e.timestamp}
                for e in recent_events
                if (ts - (e.timestamp.replace(tzinfo=timezone.utc) if e.timestamp.tzinfo is None else e.timestamp)).total_seconds() <= 1800
            ],
            active_alerts=[{"severity": a.severity, "status": a.status} for a in recent_alerts],
        )

        machine.health_score = health["score"]
        machine.risk_category = health["risk_category"]
        machine.health_factors = health
        if machine.status not in ("maintenance", "offline"):
            if evaluation.is_anomaly and evaluation.severity == "critical" or health["score"] < 45.0:
                machine.status = "critical"
            elif evaluation.is_anomaly or health["score"] < 75.0 or any(a.status == "active" for a in recent_alerts):
                machine.status = "warning"
            else:
                machine.status = "running"

        machine.updated_at = ts
        db.commit()
        db.refresh(machine)
        db.refresh(reading)

        return {
            "machine_id": machine.id,
            "machine_code": machine.code,
            "machine_status": machine.status,
            "health_score": machine.health_score,
            "risk_category": machine.risk_category,
            "health_factors": machine.health_factors,
            "reading": {
                "id": reading.id,
                "machine_id": reading.machine_id,
                "timestamp": reading.timestamp.isoformat(),
                "temperature": reading.temperature,
                "vibration": reading.vibration,
                "rpm": reading.rpm,
                "power_kw": reading.power_kw,
                "pressure_bar": reading.pressure_bar,
                "anomaly_score": reading.anomaly_score,
                "is_anomaly": reading.is_anomaly,
                "scenario_tag": reading.scenario_tag,
                "is_simulated": reading.is_simulated,
            },
            "anomaly_event": {
                "id": created_event.id,
                "machine_id": machine.id,
                "machine_code": machine.code,
                "severity": created_event.severity,
                "combined_score": created_event.combined_score,
                "explanation": created_event.explanation,
                "timestamp": created_event.timestamp.isoformat(),
            } if created_event else None,
            "alert": {
                "id": created_alert.id,
                "machine_id": machine.id,
                "machine_code": machine.code,
                "severity": created_alert.severity,
                "title": created_alert.title,
                "status": created_alert.status,
                "created_at": created_alert.created_at.isoformat(),
            } if created_alert else None,
            "maintenance_task": {
                "id": created_task.id,
                "machine_id": machine.id,
                "machine_code": machine.code,
                "title": created_task.title,
                "priority": created_task.priority,
                "status": created_task.status,
                "recommended_by_system": created_task.recommended_by_system,
            } if created_task else None,
        }

    def run_simulation_tick(self, db: Session) -> list[dict[str, Any]]:
        machines = db.scalars(select(Machine).order_by(Machine.id)).all()
        results: list[dict[str, Any]] = []
        for idx, machine in enumerate(machines):
            if machine.status == "offline":
                continue
            generated = self.simulator.generate_reading(
                baseline_profile=machine.baseline_profile,
                scenario=machine.active_scenario,
                intensity=machine.scenario_intensity,
                phase_offset=idx * 0.9,
            )
            result = self.process_telemetry(db, machine, generated)
            results.append(result)
        return results


pipeline = TelemetryPipeline()
