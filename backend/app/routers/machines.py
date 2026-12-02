from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Machine, TelemetryReading
from app.schemas import (
    MachineOut,
    MachineUpdate,
    ScenarioTriggerRequest,
    TelemetryIngestRequest,
    TelemetryReadingOut,
)
from app.services.pipeline import pipeline
from app.services.simulator import SCENARIO_DEFINITIONS
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api", tags=["machines-telemetry"])


def _serialize_machine(db: Session, machine: Machine) -> MachineOut:
    latest = db.scalars(
        select(TelemetryReading)
        .where(TelemetryReading.machine_id == machine.id)
        .order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
        .limit(1)
    ).first()
    data = MachineOut.model_validate(machine)
    if latest:
        data.latest_reading = TelemetryReadingOut.model_validate(latest)
    return data


@router.get("/machines", response_model=list[MachineOut])
def list_machines(db: Session = Depends(get_db)):
    machines = db.scalars(select(Machine).order_by(Machine.id)).all()
    return [_serialize_machine(db, m) for m in machines]


@router.get("/machines/{machine_id}", response_model=MachineOut)
def get_machine(machine_id: int, db: Session = Depends(get_db)):
    machine = db.get(Machine, machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")
    return _serialize_machine(db, machine)


@router.patch("/machines/{machine_id}", response_model=MachineOut)
def update_machine(machine_id: int, payload: MachineUpdate, db: Session = Depends(get_db)):
    machine = db.get(Machine, machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")
    if payload.status is not None:
        machine.status = payload.status
    if payload.active_scenario is not None:
        if payload.active_scenario not in SCENARIO_DEFINITIONS:
            raise HTTPException(status_code=400, detail="Unknown scenario")
        machine.active_scenario = payload.active_scenario
    machine.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(machine)
    return _serialize_machine(db, machine)


@router.get("/machines/{machine_id}/telemetry", response_model=list[TelemetryReadingOut])
def get_machine_telemetry(
    machine_id: int,
    limit: int = Query(default=60, ge=1, le=500),
    db: Session = Depends(get_db),
):
    machine = db.get(Machine, machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")
    rows = db.scalars(
        select(TelemetryReading)
        .where(TelemetryReading.machine_id == machine_id)
        .order_by(desc(TelemetryReading.timestamp), desc(TelemetryReading.id))
        .limit(limit)
    ).all()
    return [TelemetryReadingOut.model_validate(r) for r in reversed(rows)]


@router.get("/simulator/scenarios")
def list_scenarios():
    return {
        "simulated": True,
        "simulation_running": pipeline.simulation_running,
        "scenarios": [
            {"key": k, "label": v["label"], "description": v["description"]}
            for k, v in SCENARIO_DEFINITIONS.items()
        ],
    }


@router.post("/telemetry/ingest")
async def ingest_telemetry(payload: TelemetryIngestRequest, db: Session = Depends(get_db)):
    machine = db.get(Machine, payload.machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")

    result = pipeline.process_telemetry(
        db=db,
        machine=machine,
        reading_payload={
            "timestamp": datetime.now(timezone.utc),
            "temperature": payload.temperature,
            "vibration": payload.vibration,
            "rpm": payload.rpm,
            "power_kw": payload.power_kw,
            "pressure_bar": payload.pressure_bar,
            "scenario_tag": payload.scenario_tag,
            "is_simulated": True,
        },
        force_alert_on_anomaly=True,
    )
    await ws_manager.broadcast({"type": "telemetry_batch", "items": [result]})
    return result


@router.post("/simulator/trigger-anomaly")
async def trigger_anomaly(payload: ScenarioTriggerRequest, db: Session = Depends(get_db)):
    machine = db.get(Machine, payload.machine_id)
    if not machine:
        raise HTTPException(status_code=404, detail="Machine not found")

    machine.active_scenario = payload.scenario
    machine.scenario_intensity = payload.intensity
    if payload.scenario == "normal" and machine.status in ("warning", "critical"):
        machine.status = "running"
    db.commit()
    db.refresh(machine)

    result = None
    if payload.emit_immediate_reading:
        generated = pipeline.simulator.generate_reading(
            baseline_profile=machine.baseline_profile,
            scenario=payload.scenario,
            intensity=payload.intensity,
        )
        result = pipeline.process_telemetry(
            db=db,
            machine=machine,
            reading_payload=generated,
            force_alert_on_anomaly=payload.scenario != "normal",
        )
        await ws_manager.broadcast({"type": "telemetry_batch", "items": [result]})

    return {
        "machine_id": machine.id,
        "machine_code": machine.code,
        "active_scenario": machine.active_scenario,
        "scenario_intensity": machine.scenario_intensity,
        "pipeline_result": result,
    }


@router.post("/simulator/tick")
async def manual_simulation_tick(db: Session = Depends(get_db)):
    items = pipeline.run_simulation_tick(db)
    await ws_manager.broadcast({"type": "telemetry_batch", "items": items})
    return {"ticked": len(items), "items": items}


@router.post("/simulator/toggle")
def toggle_simulation(running: bool | None = None):
    if running is None:
        pipeline.simulation_running = not pipeline.simulation_running
    else:
        pipeline.simulation_running = running
    return {"simulation_running": pipeline.simulation_running}
