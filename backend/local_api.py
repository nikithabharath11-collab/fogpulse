"""Tiny local HTTP bridge for the Strands orchestrator against LocalStack or AWS."""

from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from agents.strands_orchestrator import run_orchestration
from shared.limits import MAX_BODY_BYTES, bounded_hour, bounded_trials


class Handler(BaseHTTPRequestHandler):
    def _send(self, code: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("content-type", "application/json")
        self.send_header("access-control-allow-origin", "*")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802
        if self.path.startswith("/health"):
            self._send(200, {"ok": True, "service": "fogpulse-local"})
            return
        self._send(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("content-length", "0"))
        if length > MAX_BODY_BYTES:
            self._send(413, {"error": "Request body is too large."})
            return
        raw = self.rfile.read(length) if length else b"{}"
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except json.JSONDecodeError:
            self._send(400, {"error": "Request body must be JSON."})
            return
        if not isinstance(body, dict):
            self._send(400, {"error": "Request body must be a JSON object."})
            return
        if self.path.startswith("/simulate") or self.path.startswith("/reroute"):
            result = run_orchestration(
                mode=body.get("weatherMode", "severe"),
                trials=bounded_trials(body.get("trials", 400), default=400),
                run_id="local",
                hour_ist=bounded_hour(body.get("hourIst", 6)),
            )
            self._send(200, result)
            return
        self._send(404, {"error": "not found"})

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        return


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", 8787), Handler).serve_forever()
