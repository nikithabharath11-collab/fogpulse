import { describe, expect, it } from "vitest";
import { assessHub, severityMap } from "../lib/fogPhysics";
import { getService } from "../lib/graph";
import { simulateNetwork, simulateTrip, visibilityMap } from "../lib/monteCarlo";
import { FESTIVE_TRIPS } from "../lib/trips";
import { FALLBACK_DEC20, SEVERE_COLD_WAVE, fallbackObservations } from "../lib/weather";
import type { HubId } from "../lib/types";

function scene(table: typeof FALLBACK_DEC20) {
  const observations = fallbackObservations(table, "fallback-dec20");
  const fog = observations.map(assessHub);
  return {
    severity: severityMap(fog),
    visibility: visibilityMap(observations),
  };
}

function clearScene() {
  const severity = Object.fromEntries(
    ["DEL", "LKO", "CNB", "VNS", "AGR", "JAI", "IXC", "ATQ", "PAT", "CCU", "BLR", "BOM"].map((id) => [id, 8]),
  ) as Record<HubId, number>;
  const visibility = Object.fromEntries(Object.keys(severity).map((id) => [id, 9000])) as Record<HubId, number>;
  return { severity, visibility };
}

describe("monte carlo delay cascade", () => {
  it("keeps P90 at or above P50 and is deterministic for a fixed seed", () => {
    const { severity, visibility } = scene(FALLBACK_DEC20);
    const trip = FESTIVE_TRIPS[0];
    const a = simulateTrip(trip.id, trip.label, trip.legs, severity, visibility, 400, 42);
    const b = simulateTrip(trip.id, trip.label, trip.legs, severity, visibility, 400, 42);
    expect(a.delay.p90).toBeGreaterThanOrEqual(a.delay.p50);
    expect(a.connectionSurvival).toBe(b.connectionSurvival);
    expect(a.delay.p50).toBe(b.delay.p50);
    expect(a.histogram.reduce((sum, bin) => sum + bin.count, 0)).toBe(400);
  });

  it("collapses the tight Kanpur connection under a severe cold wave and recovers it with the reroute", () => {
    const { severity, visibility } = scene(SEVERE_COLD_WAVE);
    const trip = FESTIVE_TRIPS[0];
    const original = simulateTrip(trip.id, trip.label, trip.legs, severity, visibility, 600, 7);
    const reroute = simulateTrip(
      trip.alternates[1].id,
      trip.alternates[1].label,
      trip.alternates[1].legs,
      severity,
      visibility,
      600,
      7,
    );
    expect(original.connectionSurvival).toBeLessThan(0.25);
    expect(reroute.connectionSurvival).toBeGreaterThan(0.88);
    expect(reroute.connectionSurvival).toBeGreaterThan(original.connectionSurvival + 0.5);
  });

  it("gives the planned festive trip a higher survival rate in clear weather than in fog", () => {
    const trip = FESTIVE_TRIPS[0];
    const clear = clearScene();
    const foggy = scene(SEVERE_COLD_WAVE);
    const clearRun = simulateTrip(trip.id, trip.label, trip.legs, clear.severity, clear.visibility, 400, 99);
    const fogRun = simulateTrip(trip.id, trip.label, trip.legs, foggy.severity, foggy.visibility, 400, 99);
    expect(clearRun.connectionSurvival).toBeGreaterThan(fogRun.connectionSurvival);
    expect(clearRun.connectionSurvival).toBeGreaterThan(0.7);
  });

  it("ranks fog-belt hubs above the southern trunks as bottlenecks", () => {
    const { severity, visibility } = scene(SEVERE_COLD_WAVE);
    const network = simulateNetwork(severity, visibility, 200, 3);
    expect(network.corridors.length).toBeGreaterThan(20);
    expect(network.networkDelay.p90).toBeGreaterThanOrEqual(network.networkDelay.p50);
    const top = network.bottlenecks.slice(0, 5).map((item) => item.hubId);
    expect(top.some((id) => id === "DEL" || id === "CNB" || id === "LKO" || id === "ATQ")).toBe(true);
    expect(network.bottlenecks[0].score).toBeGreaterThan(network.bottlenecks.at(-1)!.score);
  });

  it("resolves every featured itinerary service on the corridor graph", () => {
    for (const trip of FESTIVE_TRIPS) {
      for (const leg of [...trip.legs, ...trip.alternates.flatMap((alternate) => alternate.legs)]) {
        const service = getService(leg.serviceId);
        expect(service, leg.serviceId).toBeTruthy();
        expect(service?.from).toBe(leg.from);
        expect(service?.to).toBe(leg.to);
      }
    }
  });
});
