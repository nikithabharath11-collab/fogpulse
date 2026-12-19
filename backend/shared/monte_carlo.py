"""Seeded Monte Carlo delay cascade for the Lambda engine."""

from __future__ import annotations

import math
import random
from typing import Any

CAT_III = {"DEL", "BOM", "BLR", "CCU"}

# Featured Christmas Eve itinerary and its buffered reroute.
ORIGINAL = [
    {"id": "VB-22436", "mode": "rail", "from": "DEL", "to": "CNB", "dep": 360, "arr": 670, "transfer": 0},
    {"id": "6E-2884", "mode": "flight", "from": "CNB", "to": "BLR", "dep": 810, "arr": 950, "transfer": 90},
]
REROUTE = [
    {"id": "ND-12418", "mode": "rail", "from": "DEL", "to": "CNB", "dep": 1330, "arr": 1735, "transfer": 0},
    {"id": "VB-22435", "mode": "rail", "from": "CNB", "to": "DEL", "dep": 1440 + 900, "arr": 1440 + 1210, "transfer": 45},
    {"id": "6E-6205", "mode": "flight", "from": "DEL", "to": "BLR", "dep": 2880 + 100, "arr": 2880 + 265, "transfer": 150},
]


def diurnal(dep_min: int) -> float:
    hour = (dep_min % 1440) / 60
    if 4 <= hour < 9.5:
        return 1.0
    if 9.5 <= hour < 12:
        return 0.72
    if 12 <= hour < 16:
        return 0.52
    if 16 <= hour < 22:
        return 0.38
    return 0.82


def median_delay(mode: str, severity: float) -> float:
    if mode == "rail":
        cuts = ((28, 8), (48, 28), (68, 75), (85, 170), (999, 290))
    else:
        cuts = ((28, 12), (48, 32), (68, 85), (85, 160), (999, 250))
    for limit, value in cuts:
        if severity < limit:
            return float(value)
    return 250.0


def sample_delay(rng: random.Random, leg: dict[str, Any], severity: dict[str, int], visibility: dict[str, float]) -> dict[str, Any]:
    raw = max(severity.get(leg["from"], 0), severity.get(leg["to"], 0))
    effective = raw * diurnal(int(leg["dep"]))
    vis = min(visibility.get(leg["from"], 10000), visibility.get(leg["to"], 10000))
    fragile = leg["from"] not in CAT_III or leg["to"] not in CAT_III
    if leg["mode"] == "flight" and fragile and (vis < 200 or effective > 78) and rng.random() < 0.84:
        return {"cancelled": True, "delay": 0}
    median = max(median_delay(leg["mode"], effective), 3.0)
    sigma = 0.36 if leg["mode"] == "rail" else 0.42
    delay = math.exp(math.log(median) + sigma * rng.gauss(0, 1))
    return {"cancelled": False, "delay": int(min(12 * 60, delay))}


def simulate_trip(legs: list[dict[str, Any]], severity: dict[str, int], visibility: dict[str, float], trials: int, seed: int) -> dict[str, Any]:
    rng = random.Random(seed)
    survived = 0
    delays: list[int] = []
    planned_arrival = legs[-1]["arr"]
    for _ in range(trials):
        arrival = 0
        ok = True
        for index, leg in enumerate(legs):
            ready = 0 if index == 0 else arrival + leg["transfer"]
            if index > 0 and leg["dep"] < ready:
                ok = False
                break
            sample = sample_delay(rng, leg, severity, visibility)
            if sample["cancelled"]:
                ok = False
                break
            arrival = leg["arr"] + sample["delay"]
        if ok:
            survived += 1
            delays.append(max(0, arrival - planned_arrival))
        else:
            delays.append(18 * 60)
    delays.sort()
    return {
        "trials": trials,
        "connectionSurvival": survived / trials,
        "p50": delays[max(0, math.ceil(0.50 * len(delays)) - 1)],
        "p90": delays[max(0, math.ceil(0.90 * len(delays)) - 1)],
    }


def corridor_snapshot(severity: dict[str, int]) -> list[dict[str, Any]]:
    hubs = list(severity)
    rows = []
    for hub in hubs:
        rows.append({
            "corridorId": f"HUB#{hub}",
            "recordType": "LATEST",
            "severity": severity[hub],
        })
    return rows
