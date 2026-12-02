from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any
from fastapi import WebSocket


class TelemetryConnectionManager:
    """Tracks connected WebSocket clients and broadcasts live pipeline updates."""

    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections.add(websocket)

    async def disconnect(self, websocket: WebSocket) -> None:
        async with self._lock:
            self._connections.discard(websocket)

    async def broadcast(self, payload: dict[str, Any]) -> None:
        async with self._lock:
            targets = list(self._connections)
        if not targets:
            return
        stale: list[WebSocket] = []
        for ws in targets:
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        if stale:
            async with self._lock:
                for ws in stale:
                    self._connections.discard(ws)


ws_manager = TelemetryConnectionManager()


def build_maintenance_recommendation(
    machine_name: str,
    machine_code: str,
    severity: str,
    scenario: str,
    contributing_sensors: list[dict[str, Any]],
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    top_sensor = contributing_sensors[0]["sensor"] if contributing_sensors else "vibration"

    scenario_map = {
        "bearing_wear": (
            f"Inspect bearings & shaft alignment on {machine_code}",
            f"Elevated vibration and thermal friction detected on {machine_name}. Check bearing lubrication, runout, and coupling alignment.",
        ),
        "overheating": (
            f"Inspect cooling circuit & thermal load on {machine_code}",
            f"Sustained temperature rise detected on {machine_name}. Verify coolant flow, heat exchanger fins, and ambient airflow.",
        ),
        "cavitation": (
            f"Check suction pressure & impeller cavitation on {machine_code}",
            f"Pressure instability and vibration spike on {machine_name}. Inspect intake valves, strainers, and seal integrity.",
        ),
        "overload": (
            f"Verify mechanical load & drive torque on {machine_code}",
            f"Excessive kW draw and RPM sag on {machine_name}. Inspect driven load for binding, jams, or belt tension issues.",
        ),
        "pressure_drop": (
            f"Leak & seal inspection on {machine_code}",
            f"Significant pressure drop observed on {machine_name}. Pressure-test manifold, hoses, and rotary seals.",
        ),
    }

    if scenario in scenario_map:
        title, description = scenario_map[scenario]
    else:
        title = f"Diagnostic inspection for {top_sensor.replace('_', ' ')} anomaly on {machine_code}"
        description = (
            f"Automated anomaly pipeline flagged abnormal {top_sensor.replace('_', ' ')} signature on {machine_name}. "
            f"Review live telemetry trends and inspect affected subsystem."
        )

    priority = "urgent" if severity == "critical" else "high"
    due_delta = timedelta(hours=6) if severity == "critical" else timedelta(hours=24)

    return {
        "title": title,
        "description": description,
        "priority": priority,
        "due_date": now + due_delta,
    }
