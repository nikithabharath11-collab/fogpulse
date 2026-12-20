import { isHubId } from "./hubs";
import { clampTrials } from "./monteCarlo";
import type { HubId, SimulationRequest, WeatherMode } from "./types";

export const MAX_SIMULATE_BODY_BYTES = 4096;

const MODES: WeatherMode[] = ["live", "fallback", "severe"];

export type ParsedSimulateRequest =
  | { ok: true; payload: SimulationRequest }
  | { ok: false; status: number; error: string };

export function parseSimulateBody(raw: string): ParsedSimulateRequest {
  if (raw.length > MAX_SIMULATE_BODY_BYTES) {
    return { ok: false, status: 413, error: "Request body is too large." };
  }

  let body: unknown;
  try {
    body = raw.trim() === "" ? {} : JSON.parse(raw);
  } catch {
    return { ok: false, status: 400, error: "Request body must be JSON." };
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  const input = body as Record<string, unknown>;
  const weatherMode = input.weatherMode === undefined ? "live" : input.weatherMode;
  if (typeof weatherMode !== "string" || !MODES.includes(weatherMode as WeatherMode)) {
    return { ok: false, status: 400, error: "weatherMode must be live, fallback, or severe." };
  }

  const trials = readOptionalNumber(input.trials, "trials");
  if (!trials.ok) return trials;
  const seed = readOptionalNumber(input.seed, "seed");
  if (!seed.ok) return seed;
  const hourIst = readOptionalNumber(input.hourIst, "hourIst");
  if (!hourIst.ok) return hourIst;

  const overrides: Partial<Record<HubId, number>> = {};
  if (input.severityOverrides !== undefined) {
    if (!input.severityOverrides || typeof input.severityOverrides !== "object" || Array.isArray(input.severityOverrides)) {
      return { ok: false, status: 400, error: "severityOverrides must be an object." };
    }
    const entries = Object.entries(input.severityOverrides as Record<string, unknown>);
    if (entries.length > 12) {
      return { ok: false, status: 400, error: "severityOverrides has too many hubs." };
    }
    for (const [hub, value] of entries) {
      if (!isHubId(hub)) continue;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return { ok: false, status: 400, error: "severityOverrides values must be numbers." };
      }
      overrides[hub] = Math.max(0, Math.min(100, value));
    }
  }

  const tripId = readOptionalString(input.tripId, "tripId", 40);
  if (!tripId.ok) return tripId;
  const date = readOptionalString(input.date, "date", 12);
  if (!date.ok) return date;

  const origin = readOptionalHub(input.origin, "origin");
  if (!origin.ok) return origin;
  const destination = readOptionalHub(input.destination, "destination");
  if (!destination.ok) return destination;
  const via = readOptionalVia(input.via);
  if (!via.ok) return via;

  return {
    ok: true,
    payload: {
      weatherMode: weatherMode as WeatherMode,
      trials: trials.value === undefined ? 800 : clampTrials(trials.value),
      seed: seed.value === undefined ? undefined : Math.round(seed.value),
      severityOverrides: overrides,
      tripId: tripId.value ?? "del-cnb-blr",
      origin: origin.value,
      destination: destination.value,
      via: via.value,
      date: date.value,
      hourIst: hourIst.value === undefined ? 6 : Math.min(23, Math.max(0, Math.round(hourIst.value))),
    },
  };
}

function readOptionalNumber(
  value: unknown,
  field: string,
): { ok: true; value: number | undefined } | { ok: false; status: number; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return { ok: false, status: 400, error: `${field} must be a finite number.` };
  }
  return { ok: true, value };
}

function readOptionalString(
  value: unknown,
  field: string,
  max: number,
): { ok: true; value: string | undefined } | { ok: false; status: number; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value !== "string") {
    return { ok: false, status: 400, error: `${field} must be a string.` };
  }
  return { ok: true, value: value.slice(0, max) };
}

function readOptionalHub(
  value: unknown,
  field: string,
): { ok: true; value: HubId | undefined } | { ok: false; status: number; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value !== "string" || !isHubId(value)) {
    return { ok: false, status: 400, error: `${field} must be a known hub.` };
  }
  return { ok: true, value };
}

function readOptionalVia(
  value: unknown,
): { ok: true; value: HubId | "" | undefined } | { ok: false; status: number; error: string } {
  if (value === undefined || value === "") return { ok: true, value: value === "" ? "" : undefined };
  if (typeof value !== "string" || !isHubId(value)) {
    return { ok: false, status: 400, error: "via must be a known hub." };
  }
  return { ok: true, value };
}
