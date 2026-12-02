from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

from app.services.simulator import SENSOR_KEYS


@dataclass
class AnomalyEvaluation:
    statistical_score: float
    isolation_forest_score: float
    combined_score: float
    is_anomaly: bool
    severity: str
    explanation: str
    contributing_sensors: list[dict[str, Any]]
    detection_methods: dict[str, Any]


class AnomalyDetector:
    """Dual-layer anomaly detector: Statistical Z-score + Scikit-learn Isolation Forest."""

    def __init__(self) -> None:
        self._models: dict[int, tuple[StandardScaler, IsolationForest]] = {}

    def fit_machine_model(self, machine_id: int, nominal_rows: list[dict[str, float]]) -> None:
        if len(nominal_rows) < 20:
            return
        matrix = np.array([[float(r[k]) for k in SENSOR_KEYS] for r in nominal_rows], dtype=float)
        scaler = StandardScaler()
        scaled = scaler.fit_transform(matrix)
        iso = IsolationForest(
            n_estimators=50,
            contamination=0.04,
            random_state=42,
        )
        iso.fit(scaled)
        self._models[machine_id] = (scaler, iso)

    def ensure_model(self, machine_id: int, baseline_profile: dict[str, Any]) -> None:
        if machine_id in self._models:
            return
        # Bootstrap synthetic nominal training set around baseline profile if DB history is sparse
        rng = np.random.default_rng(100 + machine_id)
        rows: list[dict[str, float]] = []
        for _ in range(120):
            row = {}
            for key in SENSOR_KEYS:
                mean = float(baseline_profile[key]["mean"])
                std = float(baseline_profile[key]["std"])
                row[key] = float(mean + rng.normal(0.0, std * 0.85))
            rows.append(row)
        self.fit_machine_model(machine_id, rows)

    def evaluate(
        self,
        machine_id: int,
        reading: dict[str, float],
        baseline_profile: dict[str, Any],
        recent_rows: list[dict[str, float]] | None = None,
    ) -> AnomalyEvaluation:
        self.ensure_model(machine_id, baseline_profile)

        # 1. Statistical Z-score detection against baseline profile (blended with recent nominal spread)
        contributing: list[dict[str, Any]] = []
        z_scores: list[float] = []

        for key in SENSOR_KEYS:
            spec = baseline_profile[key]
            mean = float(spec["mean"])
            std = max(float(spec["std"]), 1e-4)
            value = float(reading[key])
            z = abs(value - mean) / std
            signed_z = (value - mean) / std
            z_scores.append(z)
            if z >= float(spec.get("warn_z", 2.8)):
                contributing.append(
                    {
                        "sensor": key,
                        "value": round(value, 2),
                        "baseline_mean": round(mean, 2),
                        "unit": spec.get("unit", ""),
                        "z_score": round(signed_z, 2),
                        "abs_z_score": round(z, 2),
                    }
                )

        contributing.sort(key=lambda item: item["abs_z_score"], reverse=True)
        max_z = max(z_scores) if z_scores else 0.0
        rms_z = float(np.sqrt(np.mean(np.square(z_scores)))) if z_scores else 0.0
        # Map statistical signal into 0-100 scale
        statistical_score = float(np.clip((max_z * 14.0) + (rms_z * 6.0), 0.0, 100.0))

        # 2. Scikit-learn Isolation Forest scoring
        scaler, iso = self._models[machine_id]
        vec = np.array([[float(reading[k]) for k in SENSOR_KEYS]], dtype=float)
        vec_scaled = scaler.transform(vec)
        # decision_function > 0 means inlier, < 0 means outlier (roughly [-0.35, +0.25])
        raw_decision = float(iso.decision_function(vec_scaled)[0])
        is_if_outlier = int(iso.predict(vec_scaled)[0]) == -1
        # Convert decision_function into 0-1 anomaly probability-like score (higher = more anomalous)
        if_score = float(np.clip((0.18 - raw_decision) / 0.42, 0.0, 1.0))

        # 3. Combine both layers transparently
        combined_score = float(np.clip(0.55 * statistical_score + 0.45 * (if_score * 100.0), 0.0, 100.0))

        is_anomaly = bool(
            max_z >= 3.0
            or (is_if_outlier and max_z >= 2.2)
            or combined_score >= 55.0
        )

        if max_z >= 4.6 or combined_score >= 78.0:
            severity = "critical"
        elif is_anomaly:
            severity = "warning"
        else:
            severity = "normal"

        if contributing:
            top_parts = [
                f"{c['sensor'].replace('_', ' ').title()} {c['value']}{c['unit']} "
                f"({c['z_score']:+.1f}σ vs nominal {c['baseline_mean']}{c['unit']})"
                for c in contributing[:3]
            ]
            explanation = (
                f"{'; '.join(top_parts)}. "
                f"Isolation Forest anomaly index {if_score:.2f} (decision {raw_decision:+.3f})."
            )
        else:
            explanation = (
                f"All sensors within nominal envelope (max deviation {max_z:.2f}σ); "
                f"Isolation Forest index {if_score:.2f}."
            )

        return AnomalyEvaluation(
            statistical_score=round(statistical_score, 2),
            isolation_forest_score=round(if_score, 3),
            combined_score=round(combined_score, 2),
            is_anomaly=is_anomaly,
            severity=severity,
            explanation=explanation,
            contributing_sensors=contributing,
            detection_methods={
                "statistical": {
                    "max_abs_z": round(max_z, 2),
                    "rms_z": round(rms_z, 2),
                    "score_0_100": round(statistical_score, 2),
                },
                "isolation_forest": {
                    "decision_function": round(raw_decision, 4),
                    "is_outlier": is_if_outlier,
                    "score_0_1": round(if_score, 3),
                },
            },
        )
