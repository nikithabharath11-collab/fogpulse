"""S3 snapshot archiver Lambda."""

from __future__ import annotations

import json
import time
from typing import Any

from agents.strands_orchestrator import run_orchestration


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    body = json.loads(event.get("body") or "{}")
    run_id = body.get("runId") or f"fp-{int(time.time())}"
    result = run_orchestration(
        mode=body.get("weatherMode", "severe"),
        trials=int(body.get("trials", 400)),
        run_id=run_id,
        hour_ist=int(body.get("hourIst", 6)),
    )
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json", "access-control-allow-origin": "*"},
        "body": json.dumps({"runId": run_id, "archive": result["archive"], "trace": result["trace"]}),
    }
