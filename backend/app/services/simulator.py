from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any
import numpy as np

SENSOR_KEYS = ("temperature", "vibration", "rpm", "power_kw", "pressure_bar")

MACHINE_DEFINITIONS: list[dict[str, Any]] = [
    {
        "code": "CNC-01",
        "name": "Haas UMC-750 5-Axis CNC",
        "machine_type": "cnc_machine",
        "location": "Bay A · Precision Machining",
        "manufacturer": "Haas Automation",
        "baseline_profile": {
            "temperature": {"mean": 54.0, "std": 1.6, "unit": "°C", "warn_z": 2.8, "crit_z": 4.5},
            "vibration": {"mean": 1.75, "std": 0.22, "unit": "mm/s", "warn_z": 2.8, "crit_z": 4.5},
            "rpm": {"mean": 8400.0, "std": 140.0, "unit": "RPM", "warn_z": 3.0, "crit_z": 4.8},
            "power_kw": {"mean": 18.6, "std": 0.9, "unit": "kW", "warn_z": 2.8, "crit_z": 4.5},
            "pressure_bar": {"mean": 6.4, "std": 0.18, "unit": "bar", "warn_z": 2.8, "crit_z": 4.5},
        },
    },
    {
        "code": "PMP-02",
        "name": "Sulzer CPT Centrifugal Pump",
        "machine_type": "industrial_pump",
        "location": "Bay B · Fluid Transfer",
        "manufacturer": "Sulzer Pumps",
        "baseline_profile": {
            "temperature": {"mean": 48.0, "std": 1.4, "unit": "°C", "warn_z": 2.8, "crit_z": 4.5},
            "vibration": {"mean": 2.05, "std": 0.24, "unit": "mm/s", "warn_z": 2.8, "crit_z": 4.5},
            "rpm": {"mean": 2950.0, "std": 45.0, "unit": "RPM", "warn_z": 3.0, "crit_z": 4.8},
            "power_kw": {"mean": 22.4, "std": 0.85, "unit": "kW", "warn_z": 2.8, "crit_z": 4.5},
            "pressure_bar": {"mean": 8.2, "std": 0.22, "unit": "bar", "warn_z": 2.8, "crit_z": 4.5},
        },
    },
    {
        "code": "MTR-03",
        "name": "ABB M3BP 75kW Drive Motor",
        "machine_type": "electric_motor",
        "location": "Bay B · Main Drive Line",
        "manufacturer": "ABB Industrial",
        "baseline_profile": {
            "temperature": {"mean": 62.5, "std": 1.8, "unit": "°C", "warn_z": 2.8, "crit_z": 4.5},
            "vibration": {"mean": 1.45, "std": 0.18, "unit": "mm/s", "warn_z": 2.8, "crit_z": 4.5},
            "rpm": {"mean": 1480.0, "std": 18.0, "unit": "RPM", "warn_z": 3.0, "crit_z": 4.8},
            "power_kw": {"mean": 52.0, "std": 1.6, "unit": "kW", "warn_z": 2.8, "crit_z": 4.5},
            "pressure_bar": {"mean": 2.4, "std": 0.10, "unit": "bar", "warn_z": 2.8, "crit_z": 4.5},
        },
    },
    {
        "code": "CNV-04",
        "name": "Dorner Heavy-Duty Belt Conveyor",
        "machine_type": "conveyor_system",
        "location": "Bay C · Final Assembly",
        "manufacturer": "Dorner Mfg",
        "baseline_profile": {
            "temperature": {"mean": 38.5, "std": 1.1, "unit": "°C", "warn_z": 2.8, "crit_z": 4.5},
            "vibration": {"mean": 1.20, "std": 0.15, "unit": "mm/s", "warn_z": 2.8, "crit_z": 4.5},
            "rpm": {"mean": 420.0, "std": 9.0, "unit": "RPM", "warn_z": 3.0, "crit_z": 4.8},
            "power_kw": {"mean": 9.4, "std": 0.45, "unit": "kW", "warn_z": 2.8, "crit_z": 4.5},
            "pressure_bar": {"mean": 4.5, "std": 0.14, "unit": "bar", "warn_z": 2.8, "crit_z": 4.5},
        },
    },
    {
        "code": "CMP-05",
        "name": "Atlas Copco GA-45 Compressor",
        "machine_type": "air_compressor",
        "location": "Bay D · Utility Plant",
        "manufacturer": "Atlas Copco",
        "baseline_profile": {
            "temperature": {"mean": 73.5, "std": 2.0, "unit": "°C", "warn_z": 2.8, "crit_z": 4.5},
            "vibration": {"mean": 2.35, "std": 0.25, "unit": "mm/s", "warn_z": 2.8, "crit_z": 4.5},
            "rpm": {"mean": 3600.0, "std": 55.0, "unit": "RPM", "warn_z": 3.0, "crit_z": 4.8},
            "power_kw": {"mean": 44.8, "std": 1.4, "unit": "kW", "warn_z": 2.8, "crit_z": 4.5},
            "pressure_bar": {"mean": 7.8, "std": 0.20, "unit": "bar", "warn_z": 2.8, "crit_z": 4.5},
        },
    },
]

SCENARIO_DEFINITIONS: dict[str, dict[str, Any]] = {
    "normal": {
        "label": "Normal Operation",
        "description": "Nominal operating envelope with natural cyclic load variance.",
        "offsets_sigma": {},
    },
    "bearing_wear": {
        "label": "Bearing Wear & Misalignment",
        "description": "Sharp high-frequency vibration spike with frictional temperature rise and higher motor draw.",
        "offsets_sigma": {"vibration": 5.8, "temperature": 3.6, "power_kw": 2.5},
    },
    "overheating": {
        "label": "Thermal Overheating",
        "description": "Cooling efficiency loss causing sustained temperature excursion and elevated power load.",
        "offsets_sigma": {"temperature": 6.4, "power_kw": 2.8, "pressure_bar": -1.8},
    },
    "cavitation": {
        "label": "Cavitation / Flow Instability",
        "description": "Sudden line pressure drop accompanied by erratic vibration and RPM oscillation.",
        "offsets_sigma": {"pressure_bar": -5.6, "vibration": 5.0, "rpm": -2.8},
    },
    "overload": {
        "label": "Mechanical Overload",
        "description": "Excessive torque demand driving high power draw, RPM sag, and thermal stress.",
        "offsets_sigma": {"power_kw": 6.2, "temperature": 4.0, "rpm": -3.6, "vibration": 3.0},
    },
    "pressure_drop": {
        "label": "Pneumatic / Seal Pressure Loss",
        "description": "Rapid pressure loss indicating seal wear or air/coolant line leak.",
        "offsets_sigma": {"pressure_bar": -6.5, "power_kw": 2.2, "temperature": 2.1},
    },
}


class SensorSimulator:
    """Generates correlated synthetic telemetry for the 5 industrial machines."""

    def __init__(self, seed: int = 42) -> None:
        self.rng = np.random.default_rng(seed)
        self._tick_counter = 0

    def generate_reading(
        self,
        baseline_profile: dict[str, Any],
        scenario: str = "normal",
        intensity: float = 1.0,
        phase_offset: float = 0.0,
        timestamp: datetime | None = None,
    ) -> dict[str, Any]:
        self._tick_counter += 1
        t = phase_offset + (self._tick_counter * 0.25)
        # Smooth load wave creates realistic cross-sensor correlation
        load_wave = math.sin(t) * 0.65 + math.cos(t * 0.37) * 0.35
        scenario_cfg = SCENARIO_DEFINITIONS.get(scenario, SCENARIO_DEFINITIONS["normal"])
        offsets: dict[str, float] = scenario_cfg["offsets_sigma"]

        values: dict[str, float] = {}
        for idx, key in enumerate(SENSOR_KEYS):
            spec = baseline_profile[key]
            mean = float(spec["mean"])
            std = float(spec["std"])
            noise = float(self.rng.normal(0.0, 0.55))
            correlated_drift = load_wave * (0.45 if key in ("temperature", "power_kw") else 0.25)
            fault_sigma = float(offsets.get(key, 0.0)) * (intensity if scenario != "normal" else 1.0)
            if scenario != "normal" and key in offsets:
                # Add jitter to abnormal signals to look realistic
                fault_sigma += float(self.rng.normal(0.0, 0.35))
            raw = mean + (noise + correlated_drift + fault_sigma) * std
            if key in ("vibration", "rpm", "power_kw", "pressure_bar"):
                raw = max(0.05, raw)
            values[key] = round(raw, 2)

        return {
            "timestamp": timestamp or datetime.now(timezone.utc),
            "temperature": values["temperature"],
            "vibration": values["vibration"],
            "rpm": values["rpm"],
            "power_kw": values["power_kw"],
            "pressure_bar": values["pressure_bar"],
            "scenario_tag": scenario,
            "is_simulated": True,
        }

    def generate_nominal_history(
        self,
        baseline_profile: dict[str, Any],
        count: int = 120,
        interval_seconds: int = 60,
        machine_index: int = 0,
    ) -> list[dict[str, Any]]:
        now = datetime.now(timezone.utc)
        readings: list[dict[str, Any]] = []
        for i in range(count):
            ts = now - timedelta(seconds=(count - i) * interval_seconds)
            readings.append(
                self.generate_reading(
                    baseline_profile=baseline_profile,
                    scenario="normal",
                    intensity=1.0,
                    phase_offset=machine_index * 1.1 + i * 0.18,
                    timestamp=ts,
                )
            )
        return readings
