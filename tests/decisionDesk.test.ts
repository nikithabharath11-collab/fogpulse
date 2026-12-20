import { describe, expect, it } from "vitest";
import { adviseConnection } from "../lib/connectionAdvisor";
import { projectObservations } from "../lib/diurnalFog";
import { buildFamilyUpdate } from "../lib/familyUpdate";
import { assessHub, severityMap } from "../lib/fogPhysics";
import { simulateTrip, visibilityMap } from "../lib/monteCarlo";
import { stressTestPlan } from "../lib/stressTest";
import { FESTIVE_TRIPS } from "../lib/trips";
import type { SimulationResponse } from "../lib/types";
import { SEVERE_COLD_WAVE, fallbackObservations } from "../lib/weather";

function severeScene() {
  const observations = projectObservations(fallbackObservations(SEVERE_COLD_WAVE, "severe-injection"), 6, "severe");
  return {
    observations,
    severity: severityMap(observations.map(assessHub)),
    visibility: visibilityMap(observations),
  };
}

function clearScene() {
  const ids = ["DEL", "LKO", "CNB", "VNS", "AGR", "JAI", "IXC", "ATQ", "PAT", "CCU", "BLR", "BOM"] as const;
  return {
    severity: Object.fromEntries(ids.map((id) => [id, 12])) as Record<(typeof ids)[number], number>,
    visibility: Object.fromEntries(ids.map((id) => [id, 8000])) as Record<(typeof ids)[number], number>,
  };
}

describe("connection decision advisor", () => {
  it("switches the severe Kanpur connection and names the next Vande Bharat", () => {
    const { severity, visibility } = severeScene();
    const advice = adviseConnection({
      leg1ServiceId: "VB-22436",
      leg2ServiceId: "6E-2884",
      observedDelayMin: 55,
      delayAgeMin: 4,
      transferMin: 90,
      severity,
      visibility,
      trials: 400,
      seed: 24122026,
    });
    expect(advice.decision).toBe("switch");
    expect(advice.survivalProbability).toBeLessThan(0.4);
    expect(advice.alert).toBe(true);
    expect(advice.alertThreshold).toBe(0.7);
    expect(advice.nextService?.serviceId).toBe("VB-22435");
    expect(advice.nextService?.expectedDeparture).toMatch(/^\d{2}:\d{2}/);
    expect(advice.reasoning.some((line) => line.includes("Alert threshold"))).toBe(true);
  });

  it("keeps a clear-weather connection and lowers confidence when the delay update is stale or missing", () => {
    const { severity, visibility } = clearScene();
    const fresh = adviseConnection({
      leg1ServiceId: "VB-22436",
      leg2ServiceId: "6E-2884",
      observedDelayMin: 15,
      delayAgeMin: 3,
      transferMin: 90,
      severity,
      visibility,
      trials: 300,
      seed: 7,
    });
    const stale = adviseConnection({
      leg1ServiceId: "VB-22436",
      leg2ServiceId: "6E-2884",
      observedDelayMin: 15,
      delayAgeMin: 30,
      transferMin: 90,
      severity,
      visibility,
      trials: 300,
      seed: 7,
    });
    const missing = adviseConnection({
      leg1ServiceId: "VB-22436",
      leg2ServiceId: "6E-2884",
      observedDelayMin: null,
      delayAgeMin: null,
      transferMin: 90,
      severity,
      visibility,
      trials: 300,
      seed: 7,
    });
    expect(fresh.decision).toBe("keep");
    expect(fresh.survivalProbability).toBeGreaterThan(0.75);
    expect(stale.confidence).toBeLessThan(fresh.confidence);
    expect(missing.confidence).toBeLessThan(stale.confidence);
    expect(missing.updateStatus).toBe("missing");
  });
});

describe("bilingual family update", () => {
  it("includes the trip, arrival, delay risk, and reroute in English and Hindi", () => {
    const { observations, severity, visibility } = severeScene();
    const trip = FESTIVE_TRIPS[0];
    const planned = simulateTrip(trip.id, trip.label, trip.legs, severity, visibility, 200, 3);
    const rerouteTrip = trip.alternates[1];
    const rerouteSim = simulateTrip(rerouteTrip.id, rerouteTrip.label, rerouteTrip.legs, severity, visibility, 200, 4);
    const result = {
      hourIst: 6,
      weather: observations,
      trip: planned,
      reroute: {
        id: rerouteTrip.id,
        label: rerouteTrip.label,
        rationale: rerouteTrip.rationale,
        legs: rerouteTrip.legs,
        simulation: rerouteSim,
        survivalLift: rerouteSim.connectionSurvival - planned.connectionSurvival,
      },
    } as SimulationResponse;
    const update = buildFamilyUpdate(result, trip);
    expect(update.english).toContain("New Delhi to Bengaluru via Kanpur");
    expect(update.english).toContain("We expect to arrive around");
    expect(update.english).toContain("unlikely to hold");
    expect(update.english).toContain("overnight flight to Bengaluru");
    expect(update.english).not.toMatch(/P50|P90|CAT III|fog cascade/);
    expect(update.hindi).toContain("नई दिल्ली");
    expect(update.hindi).toContain("पहुँचने की उम्मीद");
    expect(update.hindi).toContain("कोहरा बहुत घना");
    expect(update.hindi).toContain("दिल्ली लौटकर");
    expect(update.hindi).not.toMatch(/P50|P90|CAT III|fog cascade|Return to Delhi/);
    expect(update.combined).toContain(update.hindi);
  });
});

describe("fog stress test", () => {
  it("finds where the planned connection stops being reliable and explains each Strands alternative", () => {
    const { observations } = severeScene();
    const stress = stressTestPlan(FESTIVE_TRIPS[0], observations, 90, 180, 24122026);
    expect(stress.plannedBreakpointSeverity).not.toBeNull();
    expect(stress.plannedBreakpointSeverity ?? 100).toBeLessThanOrEqual(40);
    expect(stress.alternatives.length).toBe(3);
    expect(stress.alternatives.filter((item) => item.verdict === "chosen")).toHaveLength(1);
    expect(stress.alternatives.some((item) => item.verdict === "rejected" && item.reason.startsWith("Rejected"))).toBe(true);
    const mild = stressTestPlan(FESTIVE_TRIPS[0], observations, 20, 180, 24122026);
    expect(mild.alternatives.every((item) => !item.reason.includes("worse than 12 min") || item.delayP50 > 12)).toBe(true);
    expect(mild.alternatives.some((item) => item.reason.includes("worse than") && item.reason.includes("12 min is worse than 12 min"))).toBe(false);
    const chosen = stress.alternatives.find((item) => item.verdict === "chosen");
    const rejected = stress.alternatives.find((item) => item.verdict === "rejected");
    expect(chosen!.survival).toBeGreaterThan(rejected!.survival);
    expect(stress.strandsTool).toBe("rank_multimodal_reroutes");
    expect(stress.curve).toHaveLength(11);
  });
});
