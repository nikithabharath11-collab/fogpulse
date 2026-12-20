"""Bounds for Lambda and local API request bodies."""

from __future__ import annotations

MAX_BODY_BYTES = 4096


def bounded_trials(value: object, default: int = 800) -> int:
    try:
        trials = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        trials = default
    return max(100, min(1500, trials))


def bounded_hour(value: object, default: int = 6) -> int:
    try:
        hour = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        hour = default
    return max(0, min(23, hour))


def read_json_body(event: dict) -> tuple[dict | None, dict | None]:
    raw = event.get("body") or "{}"
    if not isinstance(raw, str):
        return None, {"statusCode": 400, "body": '{"error":"Request body must be JSON."}'}
    if len(raw.encode("utf-8")) > MAX_BODY_BYTES:
        return None, {"statusCode": 413, "body": '{"error":"Request body is too large."}'}
    import json

    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        return None, {"statusCode": 400, "body": '{"error":"Request body must be JSON."}'}
    if not isinstance(body, dict):
        return None, {"statusCode": 400, "body": '{"error":"Request body must be a JSON object."}'}
    return body, None
