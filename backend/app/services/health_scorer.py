from __future__ import annotations

from typing import Any
import numpy as np

from app.services.simulator import SENSOR_KEYS


def classify_risk(score: float) -> str:
    if score >= 85.0:
        return "low"
    if score >= 65.0:
        return "moderate"
    if score >= 40.0:
        return "high"
    return "critical"


def calculate_health_score(
    latest_reading: dict[str, float],
    baseline_profile: dict[str, Any],
    recent_readings: list[dict[str, float]],
    recent_anomalies: list[dict[str, Any]],
    active_alerts: list[dict[str, Any]],
) -> dict[str, Any]:
    """
    Transparent, deterministic 0-100 health score computed from 4 auditable penalty components:
      1. Current sensor deviation penalty (max 40 pts)
      2. Recent anomaly frequency & severity penalty (max 30 pts)
      3. Thermal/vibration upward drift trend penalty (max 15 pts)
      4. Active unresolved alert penalty (max 15 pts)
    """
    z_list = []
    worst_sensor = ("temperature", 0.0)
    for key in SENSOR_KEYS:
        spec = baseline_profile[key]
        z = abs(float(latest_reading[key]) - float(spec["mean"])) / max(float(spec["std"]), 1e-4)
        z_list.append(z)
        if z > worst_sensor[1]:
            worst_sensor = (key, z)

    rms_z = float(np.sqrt(np.mean(np.square(z_list)))) if z_list else 0.0
    excess_z = max(0.0, rms_z - 1.1)
    sensor_penalty = min(40.0, round(excess_z * 9.5 + max(0.0, worst_sensor[1] - 2.2) * 3.5, 1))

    # Recent anomalies (last ~25 readings)
    crit_count = sum(1 for a in recent_anomalies if a.get("severity") == "critical")
    warn_count = sum(1 for a in recent_anomalies if a.get("severity") == "warning")
    anomaly_penalty = min(30.0, round(crit_count * 9.0 + warn_count * 4.5, 1))

    # Trend degradation: compare last 5 readings vs previous 10 readings for temperature & vibration
    trend_penalty = 0.0
    if len(recent_readings) >= 12:
        prev_window = recent_readings[-15:-5]
        curr_window = recent_readings[-5:]
        temp_delta_z = (
            float(np.mean([r["temperature"] for r in curr_window]))
            - float(np.mean([r["temperature"] for r in prev_window]))
        ) / max(float(baseline_profile["temperature"]["std"]), 1e-4)
        vib_delta_z = (
            float(np.mean([r["vibration"] for r in curr_window]))
            - float(np.mean([r["vibration"] for r in prev_window]))
        ) / max(float(baseline_profile["vibration"]["std"]), 1e-4)
        drift = max(0.0, temp_delta_z) + max(0.0, vib_delta_z)
        trend_penalty = min(15.0, round(max(0.0, drift - 0.8) * 2.5, 1))

    # Active alerts penalty
    active_crit = sum(1 for al in active_alerts if al.get("severity") == "critical" and al.get("status") != "resolved")
    active_warn = sum(1 for al in active_alerts if al.get("severity") == "warning" and al.get("status") != "resolved")
    alert_penalty = min(15.0, round(active_crit * 8.0 + active_warn * 4.0, 1))

    total_penalty = sensor_penalty + anomaly_penalty + trend_penalty + alert_penalty
    score = round(max(0.0, min(100.0, 100.0 - total_penalty)), 1)
    risk = classify_risk(score)

    return {
        "score": score,
        "risk_category": risk,
        "total_penalty": round(total_penalty, 1),
        "factors": [
            {
                "key": "sensor_deviation",
                "label": "Live Sensor Deviation",
                "penalty": sensor_penalty,
                "max_penalty": 40.0,
                "detail": f"RMS {rms_z:.2f}σ · Peak {worst_sensor[0].replace('_', ' ')} ({worst_sensor[1]:.1f}σ)",
            },
            {
                "key": "anomaly_frequency",
                "label": "Recent Anomaly Frequency",
                "penalty": anomaly_penalty,
                "max_penalty": 30.0,
                "detail": f"{crit_count} critical, {warn_count} warning events in recent window",
            },
            {
                "key": "trend_degradation",
                "label": "Thermal & Vibration Drift",
                "penalty": trend_penalty,
                "max_penalty": 15.0,
                "detail": "Short-horizon upward shift vs recent baseline",
            },
            {
                "key": "unresolved_alerts",
                "label": "Open Alerts Load",
                "penalty": alert_penalty,
                "max_penalty": 15.0,
                "detail": f"{active_crit} critical, {active_warn} warning unresolved alerts",
            },
        ],
    }
