"""Radiation Fog Severity Index — same formula as the web engine."""

from __future__ import annotations

import math
from typing import Any


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def radiation_fog_severity(obs: dict[str, Any]) -> dict[str, Any]:
    depression = max(0.0, float(obs["temperatureC"]) - float(obs["dewPointC"]))
    depression_term = clamp((3.5 - depression) / 3.5, 0.0, 1.0)
    wind_term = clamp((12.0 - float(obs["windKmh"])) / 12.0, 0.0, 1.0)
    visibility = max(float(obs["visibilityM"]), 20.0)
    visibility_term = clamp(math.log10(10000.0 / visibility) / math.log10(10000.0 / 20.0), 0.0, 1.0)
    humidity_term = clamp((float(obs["humidity"]) - 75.0) / 25.0, 0.0, 1.0)
    index = round(100 * (0.28 * depression_term + 0.18 * wind_term + 0.40 * visibility_term + 0.14 * humidity_term))
    return {
        "hubId": obs["hubId"],
        "index": index,
        "dewPointDepressionC": round(depression, 1),
        "band": band_for(index),
    }


def band_for(index: int) -> str:
    if index >= 85:
        return "zero"
    if index >= 68:
        return "dense"
    if index >= 48:
        return "moderate"
    if index >= 28:
        return "mist"
    return "clear"
