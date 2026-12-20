import { describe, expect, it } from "vitest";
import { assessHub, severityMap } from "../lib/fogPhysics";
import { visibilityMap } from "../lib/monteCarlo";
import { simulateReunion } from "../lib/reunion";
import { SEVERE_COLD_WAVE, fallbackObservations } from "../lib/weather";
import type { HubId } from "../lib/types";

function severeScene() {
  const observations = fallbackObservations(SEVERE_COLD_WAVE, "severe-injection");
  return {
    severity: severityMap(observations.map(assessHub)),
    visibility: visibilityMap(observations),
  };
}

function clearScene() {
  const ids: HubId[] = ["DEL", "LKO", "CNB", "VNS", "AGR", "JAI", "IXC", "ATQ", "PAT", "CCU", "BLR", "BOM"];
  return {
    severity: Object.fromEntries(ids.map((id) => [id, 8])) as Record<HubId, number>,
    visibility: Object.fromEntries(ids.map((id) => [id, 9000])) as Record<HubId, number>,
  };
}

describe("family reunion sync", () => {
  it("keeps joint arrival probability at or below every traveler and names a bottleneck", () => {
    const { severity, visibility } = severeScene();
    const result = simulateReunion(severity, visibility, 300, 21);
    const lowest = Math.min(...result.travelers.map((traveler) => traveler.onTimeProbability));
    expect(result.jointArrivalProbability).toBeLessThanOrEqual(lowest + 1e-9);
    expect(result.travelers.some((traveler) => traveler.id === result.bottleneckTravelerId)).toBe(true);
    expect(result.travelers).toHaveLength(4);
  });

  it("raises joint on-time arrival with the coordinated morning plan under severe fog", () => {
    const { severity, visibility } = severeScene();
    const result = simulateReunion(severity, visibility, 400, 21);
    expect(result.jointArrivalProbability).toBeLessThan(0.45);
    expect(result.coordinatedJointProbability).toBeGreaterThan(result.jointArrivalProbability + 0.25);
    expect(result.bottleneckTravelerId).toBe("lko");
  });

  it("gives a higher joint probability in clear weather than in severe fog", () => {
    const foggy = severeScene();
    const clear = clearScene();
    const fogResult = simulateReunion(foggy.severity, foggy.visibility, 250, 5);
    const clearResult = simulateReunion(clear.severity, clear.visibility, 250, 5);
    expect(clearResult.jointArrivalProbability).toBeGreaterThan(fogResult.jointArrivalProbability);
  });
});
