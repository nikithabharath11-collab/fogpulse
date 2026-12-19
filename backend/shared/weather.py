"""Open-Meteo ingestion with a Dec 20 cold-wave fallback."""

from __future__ import annotations

import json
import urllib.request
from typing import Any

HUBS = [
    ("DEL", 28.6139, 77.2090),
    ("LKO", 26.8467, 80.9462),
    ("CNB", 26.4499, 80.3319),
    ("VNS", 25.3176, 82.9739),
    ("AGR", 27.1767, 78.0081),
    ("JAI", 26.9124, 75.7873),
    ("IXC", 30.7333, 76.7794),
    ("ATQ", 31.6340, 74.8723),
    ("PAT", 25.5941, 85.1376),
    ("CCU", 22.5726, 88.3639),
    ("BLR", 12.9716, 77.5946),
    ("BOM", 19.0760, 72.8777),
]

FALLBACK = {
    "DEL": (8.2, 7.4, 94, 2.1, 80),
    "LKO": (7.1, 6.5, 96, 1.4, 50),
    "CNB": (7.8, 7.0, 95, 1.8, 60),
    "VNS": (9.0, 8.1, 93, 2.4, 120),
    "AGR": (8.5, 7.6, 94, 2.0, 90),
    "JAI": (10.2, 7.8, 85, 3.5, 400),
    "IXC": (6.4, 5.6, 95, 1.6, 70),
    "ATQ": (5.8, 5.1, 96, 1.2, 40),
    "PAT": (10.5, 9.6, 93, 2.2, 150),
    "CCU": (14.0, 12.5, 88, 4.0, 1800),
    "BLR": (18.5, 12.0, 65, 8.0, 8000),
    "BOM": (22.0, 16.0, 70, 10.0, 6000),
}

SEVERE = {
    "DEL": (6.4, 6.1, 98, 1.1, 35),
    "LKO": (5.9, 5.7, 99, 0.8, 25),
    "CNB": (6.1, 5.9, 98, 0.9, 30),
    "VNS": (7.0, 6.7, 97, 1.2, 40),
    "AGR": (6.6, 6.3, 98, 1.0, 30),
    "JAI": (7.4, 6.8, 96, 1.6, 45),
    "IXC": (4.8, 4.5, 98, 0.7, 20),
    "ATQ": (4.2, 4.0, 99, 0.6, 20),
    "PAT": (8.1, 7.8, 97, 1.3, 40),
    "CCU": (13.2, 12.4, 92, 3.2, 900),
    "BLR": (17.8, 11.4, 64, 7.5, 7500),
    "BOM": (21.4, 15.2, 68, 9.4, 5500),
}


def observations_from_table(table: dict[str, tuple], source: str) -> list[dict[str, Any]]:
    rows = []
    for hub, *_coords in HUBS:
        temp, dew, humidity, wind, vis = table[hub]
        rows.append({
            "hubId": hub,
            "temperatureC": temp,
            "dewPointC": dew,
            "humidity": humidity,
            "windKmh": wind,
            "visibilityM": vis,
            "source": source,
        })
    return rows


def load_weather(mode: str) -> tuple[list[dict[str, Any]], str]:
    if mode == "severe":
        return observations_from_table(SEVERE, "severe-injection"), "Injected severe North India cold wave"
    if mode == "fallback":
        return observations_from_table(FALLBACK, "fallback-dec20"), "Dec 20 cold-wave fallback telemetry"
    try:
        lats = ",".join(str(hub[1]) for hub in HUBS)
        lons = ",".join(str(hub[2]) for hub in HUBS)
        url = (
            "https://api.open-meteo.com/v1/forecast"
            f"?latitude={lats}&longitude={lons}"
            "&current=temperature_2m,relative_humidity_2m,dew_point_2m,wind_speed_10m,visibility"
            "&timezone=Asia%2FKolkata&wind_speed_unit=kmh"
        )
        with urllib.request.urlopen(url, timeout=7) as response:
            payload = json.loads(response.read().decode("utf-8"))
        points = payload if isinstance(payload, list) else [payload]
        rows = []
        for index, (hub, *_coords) in enumerate(HUBS):
            current = points[index]["current"]
            fallback = FALLBACK[hub]
            rows.append({
                "hubId": hub,
                "temperatureC": current.get("temperature_2m", fallback[0]),
                "dewPointC": current.get("dew_point_2m", fallback[1]),
                "humidity": current.get("relative_humidity_2m", fallback[2]),
                "windKmh": current.get("wind_speed_10m", fallback[3]),
                "visibilityM": current.get("visibility", fallback[4]),
                "source": "open-meteo",
            })
        return rows, "Open-Meteo live telemetry"
    except Exception:
        return observations_from_table(FALLBACK, "fallback-dec20"), "Open-Meteo unreachable — Dec 20 fallback"
