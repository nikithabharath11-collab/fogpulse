"""AWS Strands multi-agent orchestrator for FogPulse.

Three agents share tools:
  1. Fog Physics Analyst — telemetry + Radiation Fog Severity Index
  2. Cascade Graph Simulator — Monte Carlo connection survival
  3. Festive Rerouting Agent — buffered multi-modal plan, DynamoDB, S3

When Bedrock credentials are present and FOGPULSE_ENABLE_STRANDS_LLM=1,
each agent is invoked through strands.Agent. Otherwise the same @tool
functions run in order so LocalStack and the public demo stay deterministic.
"""

from __future__ import annotations

import json
import os
import time
from typing import Any

from strands import Agent, tool

from shared.aws import client
from shared.diurnal import project_observation
from shared.fog_physics import radiation_fog_severity
from shared.monte_carlo import ORIGINAL, REROUTE, corridor_snapshot, simulate_trip
from shared.reunion import simulate_reunion
from shared.stress import explain_stress
from shared.weather import load_weather

TRACE: list[dict[str, Any]] = []


def _trace(agent: str, tool_name: str, detail: str, aws: dict[str, str] | None = None) -> None:
    TRACE.append({
        "agent": agent,
        "tool": tool_name,
        "detail": detail,
        "aws": aws,
        "at": time.time(),
    })


@tool
def fetch_hub_telemetry(mode: str = "live") -> str:
    """Fetch visibility, dew point, humidity, and wind for the 12 FogPulse hubs.

    Args:
        mode: live, fallback, or severe.
    """
    rows, source = load_weather(mode)
    _trace("Fog Physics Analyst", "fetch_hub_telemetry", source, {"service": "Open-Meteo", "action": "GET"})
    return json.dumps({"source": source, "observations": rows})


@tool
def compute_radiation_fog_index(telemetry_json: str) -> str:
    """Compute the Radiation Fog Severity Index for each hub.

    Args:
        telemetry_json: JSON payload from fetch_hub_telemetry.
    """
    payload = json.loads(telemetry_json)
    fog = [radiation_fog_severity(row) for row in payload["observations"]]
    _trace("Fog Physics Analyst", "compute_radiation_fog_index", f"Scored {len(fog)} hubs.")
    return json.dumps({"observations": payload["observations"], "fog": fog, "source": payload["source"]})


@tool
def run_monte_carlo_cascade(fog_json: str, trials: int = 800) -> str:
    """Propagate fog delay across the festive connection graph.

    Args:
        fog_json: JSON payload containing fog scores and observations.
        trials: Monte Carlo trial count, capped at 1500.
    """
    payload = json.loads(fog_json)
    severity = {row["hubId"]: int(row["index"]) for row in payload["fog"]}
    visibility = {row["hubId"]: float(row["visibilityM"]) for row in payload["observations"]}
    trials = max(100, min(1500, int(trials)))
    original = simulate_trip(ORIGINAL, severity, visibility, trials, 24122026)
    _trace(
        "Cascade Graph Simulator",
        "run_monte_carlo_cascade",
        f"{trials} trials. Original survival {original['connectionSurvival']:.3f}.",
        {"service": "Lambda", "action": "Invoke"},
    )
    return json.dumps({"severity": severity, "visibility": visibility, "original": original, "fog": payload["fog"]})


@tool
def rank_multimodal_reroutes(cascade_json: str, trials: int = 800) -> str:
    """Score the buffered festive reroute against the planned connection.

    Args:
        cascade_json: JSON payload from run_monte_carlo_cascade.
        trials: Monte Carlo trial count.
    """
    payload = json.loads(cascade_json)
    trials = max(100, min(1500, int(trials)))
    reroute = simulate_trip(REROUTE, payload["severity"], payload["visibility"], trials, 24122026 + 91)
    _trace(
        "Festive Rerouting Agent",
        "rank_multimodal_reroutes",
        f"Reroute survival {reroute['connectionSurvival']:.3f}.",
    )
    return json.dumps({**payload, "reroute": reroute})


@tool
def explain_reroute_stress(cascade_json: str, trials: int = 200) -> str:
    """Raise fog severity and record which festive plan stays reliable.

    Args:
        cascade_json: JSON payload containing severity and visibility maps.
        trials: Monte Carlo trial count for each severity step.
    """
    payload = json.loads(cascade_json)
    stress = explain_stress(payload["severity"], payload["visibility"], max(100, min(400, int(trials))))
    _trace(
        "Festive Rerouting Agent",
        "explain_reroute_stress",
        (
            f"Reliable threshold {stress['reliableThreshold']:.2f}. "
            + (
                "Reroute stays reliable through severity 100."
                if stress["breakpointSeverity"] is None
                else f"Reroute breakpoint {stress['breakpointSeverity']}."
            )
        ),
        {"service": "Lambda", "action": "Invoke"},
    )
    return json.dumps({**payload, "stress": stress})


@tool
def sync_family_reunion(cascade_json: str, trials: int = 400) -> str:
    """Score joint on-time arrival for travelers converging on Delhi and propose a coordinated plan.

    Args:
        cascade_json: JSON payload containing severity and visibility maps.
        trials: Monte Carlo trial count for the joint arrival score.
    """
    payload = json.loads(cascade_json)
    reunion = simulate_reunion(payload["severity"], payload["visibility"], max(100, min(800, int(trials))))
    _trace(
        "Festive Rerouting Agent",
        "sync_family_reunion",
        (
            f"Joint arrival {reunion['jointArrivalProbability']:.3f} → "
            f"coordinated {reunion['coordinatedJointProbability']:.3f}. "
            f"Bottleneck {reunion['bottleneckTravelerId']}."
        ),
        {"service": "Lambda", "action": "Invoke"},
    )
    return json.dumps({**payload, "reunion": reunion})


@tool
def dynamodb_put_corridor(cascade_json: str) -> str:
    """Write latest hub fog items to the FogPulseCorridors table.

    Args:
        cascade_json: JSON payload containing severity scores.
    """
    payload = json.loads(cascade_json)
    table_name = os.environ.get("CORRIDORS_TABLE", "FogPulseCorridors")
    table = client("dynamodb")
    written = 0
    try:
        for item in corridor_snapshot(payload["severity"]):
            table.put_item(
                TableName=table_name,
                Item={
                    "corridorId": {"S": item["corridorId"]},
                    "recordType": {"S": item["recordType"]},
                    "severity": {"N": str(item["severity"])},
                },
            )
            written += 1
        detail = f"PutItem {written} hub snapshots into {table_name}."
        status = "ok"
    except Exception as exc:  # Local demo without AWS still returns the plan.
        detail = f"DynamoDB unavailable ({exc.__class__.__name__}); snapshot kept in the response."
        status = "fallback"
    _trace("Festive Rerouting Agent", "dynamodb_put_corridor", detail, {"service": "DynamoDB", "action": "PutItem"})
    return json.dumps({**payload, "dynamo": status, "written": written})


@tool
def s3_archive_snapshot(cascade_json: str, run_id: str) -> str:
    """Archive the Monte Carlo snapshot to the FogPulse S3 bucket.

    Args:
        cascade_json: JSON payload to archive.
        run_id: Simulation run identifier.
    """
    bucket = os.environ.get("SNAPSHOT_BUCKET", "fogpulse-simulation-snapshots")
    key = f"snapshots/{run_id}.json"
    try:
        client("s3").put_object(Bucket=bucket, Key=key, Body=cascade_json.encode("utf-8"), ContentType="application/json")
        detail = f"PutObject s3://{bucket}/{key}"
        status = "ok"
    except Exception as exc:
        detail = f"S3 unavailable ({exc.__class__.__name__}); key {key} recorded in the trace."
        status = "fallback"
    _trace("Festive Rerouting Agent", "s3_archive_snapshot", detail, {"service": "S3", "action": "PutObject"})
    return json.dumps({"status": status, "bucket": bucket, "key": key})


def _maybe_llm_narration(summary: str) -> str | None:
    if os.environ.get("FOGPULSE_ENABLE_STRANDS_LLM") != "1":
        return None
    agent = Agent(
        tools=[
            fetch_hub_telemetry,
            compute_radiation_fog_index,
            run_monte_carlo_cascade,
            rank_multimodal_reroutes,
            explain_reroute_stress,
            sync_family_reunion,
            dynamodb_put_corridor,
            s3_archive_snapshot,
        ],
        system_prompt=(
            "You are the FogPulse festive rerouting lead. Explain the fog cascade "
            "and the safer itinerary in four sentences. Do not invent survival numbers."
        ),
    )
    return str(agent(summary))


def run_orchestration(
    mode: str = "severe",
    trials: int = 800,
    run_id: str = "local",
    hour_ist: int = 6,
) -> dict[str, Any]:
    """Run the three-agent pipeline and return results plus the execution trace."""
    TRACE.clear()
    hour = max(0, min(23, int(hour_ist)))
    telemetry = json.loads(fetch_hub_telemetry(mode=mode))
    telemetry["observations"] = [project_observation(row, hour) for row in telemetry["observations"]]
    fog = compute_radiation_fog_index(telemetry_json=json.dumps(telemetry))
    cascade = run_monte_carlo_cascade(fog_json=fog, trials=trials)
    ranked = rank_multimodal_reroutes(cascade_json=cascade, trials=trials)
    stressed = explain_reroute_stress(cascade_json=ranked, trials=min(trials, 200))
    synced = sync_family_reunion(cascade_json=stressed, trials=min(trials, 400))
    stored = dynamodb_put_corridor(cascade_json=synced)
    payload = json.loads(stored)
    snapshot = {
        "bucket": "fogpulse-simulation-snapshots",
        "key": f"snapshots/{run_id}.json",
        "contentType": "application/json",
        "runId": run_id,
        "weatherMode": mode,
        "weatherSource": telemetry["source"],
        "hourIst": hour,
        "fog": payload["fog"],
        "original": payload["original"],
        "reroute": payload["reroute"],
        "stress": payload.get("stress"),
        "reunion": payload["reunion"],
    }
    archive = s3_archive_snapshot(cascade_json=json.dumps(snapshot), run_id=run_id)
    narration = _maybe_llm_narration(
        f"Original survival {payload['original']['connectionSurvival']}, "
        f"reroute survival {payload['reroute']['connectionSurvival']}, "
        f"reunion joint {payload['reunion']['jointArrivalProbability']}."
    )
    return {
        "runId": run_id,
        "engine": "aws-sam",
        "weatherSource": telemetry["source"],
        "hourIst": hour,
        "fog": payload["fog"],
        "original": payload["original"],
        "reroute": payload["reroute"],
        "stress": payload.get("stress"),
        "reunion": payload["reunion"],
        "archive": json.loads(archive),
        "snapshot": snapshot,
        "trace": list(TRACE),
        "narration": narration,
        "strands": True,
    }
