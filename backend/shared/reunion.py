"""Family Reunion Sync: joint Monte Carlo arrival for travelers converging on Delhi."""

from __future__ import annotations

import random
from typing import Any

from shared.monte_carlo import sample_delay

TARGET_MIN = 20 * 60

TRAVELERS = [
    {
        "id": "blr",
        "name": "Bengaluru family",
        "planned": {"id": "6E-4418", "mode": "flight", "from": "BLR", "to": "DEL", "dep": 15 * 60 + 30, "arr": 18 * 60 + 20},
        "coordinated": {"id": "6E-2134-R", "mode": "flight", "from": "BLR", "to": "DEL", "dep": 8 * 60, "arr": 10 * 60 + 50},
    },
    {
        "id": "bom",
        "name": "Mumbai family",
        "planned": {"id": "AI-665-R", "mode": "flight", "from": "BOM", "to": "DEL", "dep": 15 * 60 + 5, "arr": 17 * 60 + 15},
        "coordinated": {"id": "6E-201-R", "mode": "flight", "from": "BOM", "to": "DEL", "dep": 8 * 60 + 45, "arr": 10 * 60 + 55},
    },
    {
        "id": "ccu",
        "name": "Kolkata family",
        "planned": {"id": "6E-5520", "mode": "flight", "from": "CCU", "to": "DEL", "dep": 15 * 60 + 40, "arr": 18 * 60 + 5},
        "coordinated": {"id": "AI-402-R", "mode": "flight", "from": "CCU", "to": "DEL", "dep": 9 * 60 + 55, "arr": 12 * 60 + 10},
    },
    {
        "id": "lko",
        "name": "Lucknow family",
        "planned": {"id": "AI-411-R", "mode": "flight", "from": "LKO", "to": "DEL", "dep": 18 * 60 + 15, "arr": 19 * 60 + 25},
        "coordinated": {"id": "ND-12229", "mode": "rail", "from": "LKO", "to": "DEL", "dep": 5 * 60 + 10, "arr": 12 * 60 + 5},
    },
]


def _score_party(
    plan: str,
    severity: dict[str, int],
    visibility: dict[str, float],
    trials: int,
    seed: int,
) -> dict[str, Any]:
    on_time = [0] * len(TRAVELERS)
    joint = 0
    for trial in range(trials):
        rng = random.Random(seed + trial * 19)
        all_ok = True
        for index, traveler in enumerate(TRAVELERS):
            leg = traveler[plan]
            sample = sample_delay(rng, leg, severity, visibility)
            arrival = None if sample["cancelled"] else leg["arr"] + sample["delay"]
            ok = arrival is not None and arrival <= TARGET_MIN
            if ok:
                on_time[index] += 1
            else:
                all_ok = False
        if all_ok:
            joint += 1
    travelers = [
        {
            "id": traveler["id"],
            "name": traveler["name"],
            "serviceId": traveler[plan]["id"],
            "onTimeProbability": on_time[index] / trials,
        }
        for index, traveler in enumerate(TRAVELERS)
    ]
    bottleneck = min(travelers, key=lambda item: item["onTimeProbability"])
    return {"jointArrivalProbability": joint / trials, "travelers": travelers, "bottleneckTravelerId": bottleneck["id"]}


def simulate_reunion(
    severity: dict[str, int],
    visibility: dict[str, float],
    trials: int = 400,
    seed: int = 24122031,
) -> dict[str, Any]:
    planned = _score_party("planned", severity, visibility, trials, seed)
    coordinated = _score_party("coordinated", severity, visibility, trials, seed + 77)
    return {
        "destination": "DEL",
        "targetLabel": "Christmas Eve 20:00 IST",
        "trials": trials,
        "jointArrivalProbability": planned["jointArrivalProbability"],
        "coordinatedJointProbability": coordinated["jointArrivalProbability"],
        "jointLift": coordinated["jointArrivalProbability"] - planned["jointArrivalProbability"],
        "bottleneckTravelerId": planned["bottleneckTravelerId"],
        "travelers": planned["travelers"],
        "coordinated": coordinated["travelers"],
        "rationale": (
            "Move every traveler onto a morning bank with several hours of slack before 20:00 IST. "
            "The Lucknow regional flight is the usual bottleneck because Amausi has no CAT III, "
            "so the dawn rail arrival is the coordinated replacement."
        ),
    }
