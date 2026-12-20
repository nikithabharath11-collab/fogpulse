import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getBrief } from "../app/api/brief/route";
import { POST } from "../app/api/simulate/route";
import { resetBriefs } from "../lib/brief";
import { resetSimulationRateLimit } from "../lib/rateLimit";
import { parseSimulateBody } from "../lib/simulateRequest";

afterEach(() => {
  resetSimulationRateLimit();
  resetBriefs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.AWS_API_URL;
});

function request(body: string, cookie?: string, forwarded = "203.0.113.10"): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(body)),
    "x-forwarded-for": forwarded,
  };
  if (cookie) headers.cookie = cookie;
  return new Request("http://127.0.0.1/api/simulate", { method: "POST", headers, body });
}

function cookieFrom(response: Response): string {
  const header = response.headers.get("set-cookie") ?? "";
  return header.split(";")[0] ?? "";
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

  it("rate limits one visitor even when the forwarding header changes", async () => {
    const body = JSON.stringify({ weatherMode: "fallback", trials: 100, tripId: "del-cnb-blr" });
    const first = await POST(request(body, undefined, "198.51.100.1"));
    const cookie = cookieFrom(first);
    expect(cookie.startsWith("fogpulse_vid=")).toBe(true);
    let limited = false;
    for (let index = 0; index < 40; index += 1) {
      const response = await POST(request(body, cookie, `198.51.100.${index + 2}`));
      if (response.status === 429) limited = true;
    }
    expect(limited).toBe(true);
  });

  it("returns a generic error when the simulation throws", async () => {
    const engine = await import("../lib/engine");
    vi.spyOn(engine, "runSimulation").mockRejectedValue(new Error("secret stack detail"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(request(JSON.stringify({ weatherMode: "severe", trials: 100 })));
    const data = await response.json();
    expect(response.status).toBe(500);
    expect(data.error).toBe("Simulation failed.");
    expect(JSON.stringify(data)).not.toContain("secret stack detail");
    expect(errorSpy).toHaveBeenCalled();
  });

  it("exports only the requesting visitor's own brief", async () => {
    const first = await POST(request(JSON.stringify({
      weatherMode: "severe",
      trials: 100,
      seed: 11,
      tripId: "del-cnb-blr",
      hourIst: 6,
    })));
    const second = await POST(request(JSON.stringify({
      weatherMode: "fallback",
      trials: 100,
      seed: 22,
      tripId: "del-cnb-blr",
      hourIst: 14,
    })));
    const firstBrief = await getBrief(new Request("http://127.0.0.1/api/brief?format=json", {
      headers: { cookie: cookieFrom(first) },
    }));
    const secondBrief = await getBrief(new Request("http://127.0.0.1/api/brief?format=json", {
      headers: { cookie: cookieFrom(second) },
    }));
    const missing = await getBrief(new Request("http://127.0.0.1/api/brief?format=json"));
    const firstData = await firstBrief.json();
    const secondData = await secondBrief.json();
    const firstRun = await first.json();
    const secondRun = await second.json();

    expect(firstBrief.status).toBe(200);
    expect(secondBrief.status).toBe(200);
    expect(missing.status).toBe(404);
    expect(firstData.runId).toBe(firstRun.runId);
    expect(secondData.runId).toBe(secondRun.runId);
    expect(firstData.runId).not.toBe(secondData.runId);
    expect(firstData.hourIst).toBe(6);
    expect(secondData.hourIst).toBe(14);
  });

  it("requires an API key on the SAM API", () => {
    const template = readFileSync(path.join(process.cwd(), "infrastructure", "template.yaml"), "utf8");
    expect(template).toContain("ApiKeyRequired: true");
    expect(template).toContain("RateLimit: 2");
  });
});
