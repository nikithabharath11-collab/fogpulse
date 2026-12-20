"""Monte Carlo cascade Lambda."""

from __future__ import annotations

from typing import Any

from agents.strands_orchestrator import (
    compute_radiation_fog_index,
    fetch_hub_telemetry,
    run_monte_carlo_cascade,
)
from shared.limits import bounded_trials, read_json_body


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    body, error = read_json_body(event)
    if error:
        return {**error, "headers": {"content-type": "application/json"}}
    assert body is not None
    mode = body.get("weatherMode", "severe")
    trials = bounded_trials(body.get("trials", 800))
    telemetry = fetch_hub_telemetry(mode=mode)
    fog = compute_radiation_fog_index(telemetry_json=telemetry)
    cascade = run_monte_carlo_cascade(fog_json=fog, trials=trials)
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json", "access-control-allow-origin": "*"},
        "body": cascade,
    }
