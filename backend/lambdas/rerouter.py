"""Strands multi-agent rerouting Lambda."""

from __future__ import annotations

import json
import time
from typing import Any

from agents.strands_orchestrator import run_orchestration
from shared.limits import bounded_hour, bounded_trials, read_json_body


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    body, error = read_json_body(event)
    if error:
        return {**error, "headers": {"content-type": "application/json"}}
    assert body is not None
    mode = body.get("weatherMode", "severe")
    trials = bounded_trials(body.get("trials", 800))
    run_id = f"fp-{int(time.time())}"
    result = run_orchestration(
        mode=mode,
        trials=trials,
        run_id=run_id,
        hour_ist=bounded_hour(body.get("hourIst", 6)),
    )
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json", "access-control-allow-origin": "*"},
        "body": json.dumps(result),
    }
