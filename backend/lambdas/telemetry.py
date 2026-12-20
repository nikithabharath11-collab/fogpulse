"""Telemetry ingestion Lambda."""

from __future__ import annotations

import json
from typing import Any

from agents.strands_orchestrator import compute_radiation_fog_index, fetch_hub_telemetry


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    params = event.get("queryStringParameters") or {}
    mode = params.get("mode", "live")
    telemetry = fetch_hub_telemetry(mode=mode)
    fog = compute_radiation_fog_index(telemetry_json=telemetry)
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json", "access-control-allow-origin": "*"},
        "body": fog,
    }
