from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


class TelemetryReadingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    machine_id: int
    timestamp: datetime
    temperature: float
    vibration: float
    rpm: float
    power_kw: float
    pressure_bar: float
    anomaly_score: float
    is_anomaly: bool
    scenario_tag: str
    is_simulated: bool


class MachineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    machine_type: str
    location: str
    manufacturer: str
    status: str
    health_score: float
    risk_category: str
    health_factors: dict[str, Any]
    baseline_profile: dict[str, Any]
    active_scenario: str
    scenario_intensity: float
    is_simulated: bool
    updated_at: datetime
    latest_reading: TelemetryReadingOut | None = None


class MachineUpdate(BaseModel):
    status: Literal["running", "warning", "critical", "maintenance", "offline"] | None = None
    active_scenario: str | None = None


class TelemetryIngestRequest(BaseModel):
    machine_id: int
    temperature: float = Field(..., ge=-50, le=500)
    vibration: float = Field(..., ge=0, le=100)
    rpm: float = Field(..., ge=0, le=50000)
    power_kw: float = Field(..., ge=0, le=1000)
    pressure_bar: float = Field(..., ge=0, le=200)
    scenario_tag: str = "manual_ingest"


class ScenarioTriggerRequest(BaseModel):
    machine_id: int
    scenario: Literal[
        "normal",
        "bearing_wear",
        "overheating",
        "cavitation",
        "overload",
        "pressure_drop",
    ]
    intensity: float = Field(default=1.4, ge=0.5, le=3.0)
    emit_immediate_reading: bool = True


class AnomalyEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    machine_id: int
    machine_code: str | None = None
    machine_name: str | None = None
    telemetry_id: int | None
    timestamp: datetime
    statistical_score: float
    isolation_forest_score: float
    combined_score: float
    severity: str
    explanation: str
    contributing_sensors: list[dict[str, Any]]
    detection_methods: dict[str, Any]


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    machine_id: int
    machine_code: str | None = None
    machine_name: str | None = None
    anomaly_event_id: int | None
    severity: str
    title: str
    message: str
    status: str
    created_at: datetime
    acknowledged_at: datetime | None
    acknowledged_by: str | None
    resolved_at: datetime | None
    resolution_note: str | None


class AlertAcknowledgeRequest(BaseModel):
    acknowledged_by: str = "Plant Operator"


class AlertResolveRequest(BaseModel):
    resolution_note: str = "Inspected and mitigated"
    reset_scenario_to_normal: bool = True


class MaintenanceTaskCreate(BaseModel):
    machine_id: int
    alert_id: int | None = None
    title: str = Field(..., min_length=3, max_length=160)
    description: str = Field(..., min_length=3)
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    due_date: datetime
    assigned_to: str = "Reliability Team"


class MaintenanceTaskUpdate(BaseModel):
    status: Literal["open", "in_progress", "completed", "cancelled"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None
    due_date: datetime | None = None
    assigned_to: str | None = None
    description: str | None = None


class MaintenanceTaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    machine_id: int
    machine_code: str | None = None
    machine_name: str | None = None
    alert_id: int | None
    title: str
    description: str
    priority: str
    status: str
    due_date: datetime
    recommended_by_system: bool
    assigned_to: str
    created_at: datetime
    updated_at: datetime
    completed_at: datetime | None
