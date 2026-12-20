import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../app/api/simulate/route";
import { resetSimulationRateLimit } from "../lib/rateLimit";
import { parseSimulateBody } from "../lib/simulateRequest";

afterEach(() => {
  resetSimulationRateLimit();
  vi.unstubAllGlobals();
  delete process.env.AWS_API_URL;
});

function request(body: string, ip = "203.0.113.10"): Request {
  return new Request("http://127.0.0.1/api/simulate", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
      "x-forwarded-for": ip,
    },
    body,
  });
}

describe("public simulation route", () => {
  it("rejects malformed and oversized bodies", () => {
    expect(parseSimulateBody("not-json").ok).toBe(false);
    expect(parseSimulateBody("[]")).toMatchObject({ ok: false, status: 400 });
    expect(parseSimulateBody(JSON.stringify({ weatherMode: "storm" }))).toMatchObject({ ok: false, status: 400 });
    expect(parseSimulateBody(JSON.stringify({ trials: "800" }))).toMatchObject({ ok: false, status: 400 });
    expect(parseSimulateBody("x".repeat(5000))).toMatchObject({ ok: false, status: 413 });
  });

  it("clamps trial counts and hour values", () => {
    const parsed = parseSimulateBody(JSON.stringify({ trials: 9000, hourIst: 40, weatherMode: "severe" }));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.payload.trials).toBe(1500);
      expect(parsed.payload.hourIst).toBe(23);
    }
  });

  it("runs the local engine and does not call AWS even when AWS_API_URL is set", async () => {
    process.env.AWS_API_URL = "https://example.execute-api.ap-south-1.amazonaws.com/prod";
    const fetchSpy = vi.fn(async () => {
      throw new Error("public simulation must not call AWS");
    });
    vi.stubGlobal("fetch", fetchSpy);

    const response = await POST(request(JSON.stringify({
      weatherMode: "severe",
      trials: 120,
      seed: 7,
      tripId: "del-cnb-blr",
      hourIst: 6,
    })));
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.engine).toBe("node-local");
    expect(data.trip.connectionSurvival).toBeLessThan(0.4);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rate limits repeated callers", async () => {
    const body = JSON.stringify({ weatherMode: "fallback", trials: 100, tripId: "del-cnb-blr" });
    let limited = false;
    for (let index = 0; index < 41; index += 1) {
      const response = await POST(request(body, "198.51.100.20"));
      if (response.status === 429) limited = true;
    }
    expect(limited).toBe(true);
  });

  it("requires an API key on the SAM API", () => {
    const template = readFileSync(path.join(process.cwd(), "infrastructure", "template.yaml"), "utf8");
    expect(template).toContain("ApiKeyRequired: true");
    expect(template).toContain("RateLimit: 2");
  });
});
