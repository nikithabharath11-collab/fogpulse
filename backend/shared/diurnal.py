"""Diurnal radiation-fog intensity used by the Lambda timeline and reunion scorer."""

from __future__ import annotations

from typing import Any

FOG_BELT = {"DEL", "LKO", "CNB", "VNS", "AGR", "JAI", "IXC", "ATQ", "PAT"}

CURVE = [
    (0, 0.70),
    (2, 0.84),
    (4, 1.00),
    (6.5, 1.00),
    (8.5, 0.96),
    (10.5, 0.62),
    (12, 0.40),
    (15, 0.28),
    (18, 0.26),
    (21, 0.38),
    (23, 0.58),
    (24, 0.70),
]

SOUTHERN_CURVE = [
    (0, 0.22),
    (6, 0.28),
    (10.5, 0.18),
    (16, 0.12),
    (21, 0.16),
    (24, 0.22),
]


def radiation_fog_intensity(hour: float, fog_belt: bool = True) -> float:
    points = CURVE if fog_belt else SOUTHERN_CURVE
    h = hour % 24
    for index in range(1, len(points)):
        h1, v1 = points[index - 1]
        h2, v2 = points[index]
        if h <= h2:
            t = (h - h1) / (h2 - h1)
            return v1 + (v2 - v1) * t
    return points[-1][1]


def project_observation(obs: dict[str, Any], hour: float) -> dict[str, Any]:
    """Treat severe/fallback telemetry as the dawn peak, then apply the IST curve."""
    fog_belt = obs["hubId"] in FOG_BELT
    intensity = radiation_fog_intensity(hour, fog_belt)
    peak_visibility = float(obs["visibilityM"])
    peak_temp = float(obs["temperatureC"])
    peak_dew = float(obs["dewPointC"])
    peak_wind = float(obs["windKmh"])
    peak_humidity = float(obs["humidity"])
    clear_visibility = max(peak_visibility, 5200 if fog_belt else 9000)
    clear_depression = max(peak_temp - peak_dew, 4.2 if fog_belt else 6)
    clear_wind = max(peak_wind, 9 if fog_belt else 11)
    clear_humidity = min(peak_humidity, 68 if fog_belt else 62)
    peak_depression = max(0.0, peak_temp - peak_dew)

    visibility = clear_visibility + (peak_visibility - clear_visibility) * intensity
    depression = clear_depression + (peak_depression - clear_depression) * intensity
    temperature = (peak_temp + 6) + (peak_temp - (peak_temp + 6)) * intensity
    wind = clear_wind + (peak_wind - clear_wind) * intensity
    humidity = clear_humidity + (peak_humidity - clear_humidity) * intensity
    return {
        **obs,
        "temperatureC": round(temperature, 1),
        "dewPointC": round(temperature - depression, 1),
        "humidity": int(round(humidity)),
        "windKmh": round(wind, 1),
        "visibilityM": int(round(visibility)),
        "observedAt": f"{int(hour) % 24:02d}:00 IST",
    }
