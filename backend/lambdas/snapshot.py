"""S3 snapshot archiver Lambda."""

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
    run_id = body.get("runId") or f"fp-{int(time.time())}"
    result = run_orchestration(
        mode=body.get("weatherMode", "severe"),
        trials=bounded_trials(body.get("trials", 400), default=400),
        run_id=run_id,
        hour_ist=bounded_hour(body.get("hourIst", 6)),
    )
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json", "access-control-allow-origin": "*"},
        "body": json.dumps({"runId": run_id, "archive": result["archive"], "trace": result["trace"]}),
    }
