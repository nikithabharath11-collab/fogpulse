"""Telemetry ingestion Lambda."""

from __future__ import annotations

import html
import json
from typing import Any

from agents.strands_orchestrator import compute_radiation_fog_index, fetch_hub_telemetry

HUB_NAMES = {
    "DEL": "Delhi",
    "LKO": "Lucknow",
    "CNB": "Kanpur",
    "AGR": "Agra",
    "IXC": "Chandigarh",
    "ATQ": "Amritsar",
    "JAI": "Jaipur",
    "VNS": "Varanasi",
    "PAT": "Patna",
    "CCU": "Kolkata",
    "BOM": "Mumbai",
    "BLR": "Bengaluru",
    "MAA": "Chennai",
}

LIVE_APP = "https://fogpulse.apps.grok.bot"
AWS_ROOT = "https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod"
AWS_SEVERE = "https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe"


def _wants_html(event: dict[str, Any]) -> bool:
    headers = event.get("headers") or {}
    accept = ""
    for key, value in headers.items():
        if str(key).lower() == "accept":
            accept = str(value or "")
    params = event.get("queryStringParameters") or {}
    if str(params.get("format", "")).lower() == "json":
        return False
    if str(params.get("format", "")).lower() == "html":
        return True
    return "text/html" in accept.lower()


def _cell(value: Any) -> str:
    return html.escape("" if value is None else str(value))


def _page(payload: dict[str, Any], mode: str) -> str:
    fog_by_hub = {row.get("hubId"): row for row in payload.get("fog", [])}
    rows = []
    for obs in payload.get("observations", []):
        hub = obs.get("hubId", "")
        fog = fog_by_hub.get(hub, {})
        name = HUB_NAMES.get(hub, hub)
        band = str(fog.get("band", ""))
        rows.append(
            "<tr>"
            f"<td><strong>{_cell(name)}</strong> <span class='code'>{_cell(hub)}</span></td>"
            f"<td>{_cell(obs.get('temperatureC'))} °C</td>"
            f"<td>{_cell(obs.get('dewPointC'))} °C</td>"
            f"<td>{_cell(obs.get('humidity'))}%</td>"
            f"<td>{_cell(obs.get('windKmh'))} km/h</td>"
            f"<td>{_cell(obs.get('visibilityM'))} m</td>"
            f"<td>{_cell(fog.get('index'))}</td>"
            f"<td><span class='band band-{_cell(band)}'>{_cell(band)}</span></td>"
            "</tr>"
        )
    severe = mode == "severe"
    title = "Severe fog scenario" if severe else "Live fog telemetry"
    source = _cell(payload.get("source", ""))
    other = (
        f'<a href="{AWS_ROOT}">View live telemetry</a>'
        if severe
        else f'<a href="{AWS_SEVERE}">View severe fog scenario</a>'
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FogPulse · {title} · AWS</title>
<style>
  :root {{ color-scheme: light; }}
  body {{ margin: 0; font-family: system-ui, -apple-system, Segoe UI, sans-serif; background: #f4f7fb; color: #172033; }}
  header {{ background: #102a43; color: white; padding: 28px 24px; }}
  header h1 {{ margin: 0 0 6px; font-size: 28px; }}
  header p {{ margin: 0; color: #d9e2ec; }}
  main {{ max-width: 1100px; margin: 0 auto; padding: 24px; }}
  .status {{ display: inline-block; background: #d9f5e5; color: #12633a; border-radius: 999px; padding: 4px 12px; font-weight: 600; font-size: 14px; margin-bottom: 12px; }}
  .links {{ display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0 22px; }}
  .links a {{ background: white; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 14px; color: #0b5cad; text-decoration: none; font-weight: 600; }}
  .links a.primary {{ background: #0b5cad; color: white; border-color: #0b5cad; }}
  .table-wrap {{ overflow-x: auto; background: white; border-radius: 12px; box-shadow: 0 1px 4px rgba(16,42,67,.12); }}
  table {{ width: 100%; border-collapse: collapse; min-width: 760px; }}
  th, td {{ text-align: left; padding: 11px 14px; border-bottom: 1px solid #e5eaf0; }}
  th {{ background: #eaf0f6; font-size: 13px; text-transform: uppercase; letter-spacing: .03em; color: #486581; }}
  .code {{ color: #627d98; font-size: 13px; }}
  .band {{ border-radius: 999px; padding: 2px 10px; font-size: 13px; font-weight: 600; background: #e5eaf0; }}
  .band-clear {{ background: #d9f5e5; color: #12633a; }}
  .band-moderate {{ background: #fff1cc; color: #7a5200; }}
  .band-zero, .band-dense, .band-severe {{ background: #fde2e1; color: #9b1c1c; }}
  footer {{ color: #627d98; font-size: 14px; margin-top: 18px; }}
</style>
</head>
<body>
<header>
  <h1>FogPulse</h1>
  <p>{title} from the live AWS deployment in ap-south-1 (Mumbai)</p>
</header>
<main>
  <span class="status">Running on AWS · API Gateway and Lambda</span>
  <p>Source: {source}. The table shows observations and the radiation fog score for {len(rows)} hubs.</p>
  <nav class="links">
    <a class="primary" href="{LIVE_APP}">Open the FogPulse live app</a>
    {other}
  </nav>
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>Hub</th><th>Temperature</th><th>Dew point</th><th>Humidity</th><th>Wind</th><th>Visibility</th><th>Fog index</th><th>Fog band</th></tr>
      </thead>
      <tbody>
        {''.join(rows)}
      </tbody>
    </table>
  </div>
  <footer>Served by AWS Lambda through Amazon API Gateway. Add <code>?format=json</code> to this address to get the raw JSON data.</footer>
</main>
</body>
</html>"""


def handler(event: dict[str, Any], _context: Any) -> dict[str, Any]:
    params = event.get("queryStringParameters") or {}
    mode = params.get("mode", "live")
    telemetry = fetch_hub_telemetry(mode=mode)
    fog = compute_radiation_fog_index(telemetry_json=telemetry)
    if _wants_html(event):
        return {
            "statusCode": 200,
            "headers": {
                "content-type": "text/html; charset=utf-8",
                "access-control-allow-origin": "*",
                "vary": "Accept",
            },
            "body": _page(json.loads(fog), mode),
        }
    return {
        "statusCode": 200,
        "headers": {
            "content-type": "application/json",
            "access-control-allow-origin": "*",
            "vary": "Accept",
        },
        "body": fog,
    }
