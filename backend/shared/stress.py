"""Fog stress ranking used by the Strands festive rerouting agent."""

from __future__ import annotations

from typing import Any

from shared.monte_carlo import ORIGINAL, REROUTE, simulate_trip

RELIABLE = 0.80


def _scale(severity: dict[str, int], visibility: dict[str, float], level: int) -> tuple[dict[str, int], dict[str, float]]:
    fog_belt = {"DEL", "LKO", "CNB", "VNS", "AGR", "JAI", "IXC", "ATQ", "PAT"}
    scaled_severity = {}
    scaled_visibility = {}
    for hub, value in severity.items():
        index = level if hub in fog_belt else int(round(level * 0.22))
        scaled_severity[hub] = index
        if index >= 85:
            scaled_visibility[hub] = min(float(visibility.get(hub, 10000)), 40)
        elif index >= 68:
            scaled_visibility[hub] = min(float(visibility.get(hub, 10000)), 120)
        elif index >= 48:
            scaled_visibility[hub] = min(float(visibility.get(hub, 10000)), 400)
        else:
            scaled_visibility[hub] = max(float(visibility.get(hub, 10000)), 4000)
    return scaled_severity, scaled_visibility


def explain_stress(
    severity: dict[str, int],
    visibility: dict[str, float],
    trials: int = 200,
    seed: int = 24122026,
) -> dict[str, Any]:
    curve = []
    breakpoint = None
    for level in range(0, 101, 10):
        scaled_severity, scaled_visibility = _scale(severity, visibility, level)
        original = simulate_trip(ORIGINAL, scaled_severity, scaled_visibility, trials, seed)
        reroute = simulate_trip(REROUTE, scaled_severity, scaled_visibility, trials, seed + 91)
        chosen = "reroute" if reroute["connectionSurvival"] >= original["connectionSurvival"] else "original"
        curve.append({
            "severity": level,
            "original": original["connectionSurvival"],
            "reroute": reroute["connectionSurvival"],
            "chosen": chosen,
        })
        if breakpoint is None and reroute["connectionSurvival"] < RELIABLE:
            breakpoint = level
    latest = curve[-1]
    return {
        "tool": "explain_reroute_stress",
        "reliableThreshold": RELIABLE,
        "breakpointSeverity": breakpoint,
        "curve": curve,
        "alternatives": [
            {
                "id": "original",
                "survival": latest["original"],
                "verdict": "chosen" if latest["chosen"] == "original" else "rejected",
            },
            {
                "id": "reroute",
                "survival": latest["reroute"],
                "verdict": "chosen" if latest["chosen"] == "reroute" else "rejected",
            },
        ],
    }
