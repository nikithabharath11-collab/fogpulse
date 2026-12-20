import { HUB_BY_ID } from "./hubs";
import { simulateTrip, visibilityMap } from "./monteCarlo";
import type { FestiveTrip, HubId, TripSimulation, WeatherObservation } from "./types";

export const RELIABLE_SURVIVAL = 0.8;

export interface StressAlternative {
  id: string;
  label: string;
  survival: number;
  delayP50: number;
  verdict: "chosen" | "rejected";
  reason: string;
}

export interface StressPoint {
  severity: number;
  plannedSurvival: number;
  recommendedSurvival: number;
  recommendedId: string;
}

export interface StressTestResult {
  severity: number;
  reliableThreshold: number;
  recommendedId: string;
  recommendedLabel: string;
  recommendedSurvival: number;
  breakpointSeverity: number | null;
  plannedBreakpointSeverity: number | null;
  holdsThroughMax: boolean;
  alternatives: StressAlternative[];
  curve: StressPoint[];
  strandsTool: string;
  explanation: string;
}

export function stressTestPlan(
  trip: FestiveTrip,
  weather: WeatherObservation[],
  severity: number,
  trials = 240,
  seed = 24122026,
): StressTestResult {
  const level = clamp(Math.round(severity), 0, 100);
  const curve: StressPoint[] = [];
  for (let step = 0; step <= 100; step += 10) {
    curve.push(scoreLevel(trip, weather, step, trials, seed));
  }
  if (!curve.some((point) => point.severity === level)) {
    curve.push(scoreLevel(trip, weather, level, trials, seed));
    curve.sort((a, b) => a.severity - b.severity);
  }

  const current = scoreAlternatives(trip, weather, level, trials, seed);
  const recommendedAtLowFog = scoreLevel(trip, weather, 0, trials, seed).recommendedId;
  const breakpoint = curve.find((point) => {
    const scored = scoreAlternatives(trip, weather, point.severity, trials, seed);
    const plan = scored.find((item) => item.id === recommendedAtLowFog);
    return (plan?.survival ?? 0) < RELIABLE_SURVIVAL;
  });
  const plannedBreakpoint = curve.find((point) => point.plannedSurvival < RELIABLE_SURVIVAL);
  const chosen = current.find((item) => item.verdict === "chosen") ?? current[0];

  return {
    severity: level,
    reliableThreshold: RELIABLE_SURVIVAL,
    recommendedId: chosen.id,
    recommendedLabel: chosen.label,
    recommendedSurvival: chosen.survival,
    breakpointSeverity: breakpoint?.severity ?? null,
    plannedBreakpointSeverity: plannedBreakpoint?.severity ?? null,
    holdsThroughMax: breakpoint === undefined,
    alternatives: current,
    curve,
    strandsTool: "rank_multimodal_reroutes",
    explanation: breakpoint
      ? `AWS Strands Festive Rerouting Agent keeps ${chosen.label} as the reliable plan only while connection survival stays at or above ${(RELIABLE_SURVIVAL * 100).toFixed(0)}%. The plan chosen in clear weather stops being reliable at fog severity ${breakpoint.severity}.`
      : `AWS Strands Festive Rerouting Agent keeps ${chosen.label} reliable through fog severity 100, because its connection survival stays at or above ${(RELIABLE_SURVIVAL * 100).toFixed(0)}%.`,
  };
}

function scoreLevel(
  trip: FestiveTrip,
  weather: WeatherObservation[],
  severity: number,
  trials: number,
  seed: number,
): StressPoint {
  const alternatives = scoreAlternatives(trip, weather, severity, trials, seed);
  const chosen = alternatives.find((item) => item.verdict === "chosen") ?? alternatives[0];
  const planned = alternatives.find((item) => item.id === trip.id) ?? alternatives[0];
  return {
    severity,
    plannedSurvival: planned.survival,
    recommendedSurvival: chosen.survival,
    recommendedId: chosen.id,
  };
}

function scoreAlternatives(
  trip: FestiveTrip,
  weather: WeatherObservation[],
  severity: number,
  trials: number,
  seed: number,
): StressAlternative[] {
  const scene = sceneAt(weather, severity);
  const plans: Array<{ id: string; label: string; legs: FestiveTrip["legs"]; rationale: string }> = [
    { id: trip.id, label: `Planned: ${trip.label}`, legs: trip.legs, rationale: trip.summary },
    ...trip.alternates.map((alternate) => ({
      id: alternate.id,
      label: alternate.label,
      legs: alternate.legs,
      rationale: alternate.rationale,
    })),
  ];

  const scored = plans.map((plan, index) => {
    const simulation = simulateTrip(plan.id, plan.label, plan.legs, scene.severity, scene.visibility, trials, seed + index * 13);
    return { plan, simulation };
  });
  scored.sort((a, b) => b.simulation.connectionSurvival - a.simulation.connectionSurvival || a.simulation.delay.p50 - b.simulation.delay.p50);
  const best = scored[0];

  return scored.map((item) => {
    const chosen = item.plan.id === best.plan.id;
    return {
      id: item.plan.id,
      label: item.plan.label,
      survival: item.simulation.connectionSurvival,
      delayP50: item.simulation.delay.p50,
      verdict: chosen ? "chosen" : "rejected",
      reason: chosen
        ? `Chosen by rank_multimodal_reroutes: highest connection survival at ${(item.simulation.connectionSurvival * 100).toFixed(1)}%.`
        : rejectReason(item.simulation, best.simulation, item.plan.rationale),
    };
  });
}

function rejectReason(simulation: TripSimulation, best: TripSimulation, rationale: string): string {
  if (simulation.connectionSurvival + 0.02 < best.connectionSurvival) {
    return `Rejected: survival ${(simulation.connectionSurvival * 100).toFixed(1)}% trails the chosen plan at ${(best.connectionSurvival * 100).toFixed(1)}%. ${rationale}`;
  }
  if (simulation.delay.p50 > best.delay.p50) {
    return `Rejected: survival is close, but P50 delay ${simulation.delay.p50} min is worse than ${best.delay.p50} min.`;
  }
  return `Rejected: survival and P50 delay match the chosen plan, which ranked first for this severity.`;
}

function sceneAt(weather: WeatherObservation[], severity: number): {
  severity: Record<HubId, number>;
  visibility: Record<HubId, number>;
} {
  const observations = weather.map((observation) => {
    const fogBelt = HUB_BY_ID[observation.hubId].fogBelt;
    const index = fogBelt ? severity : Math.round(severity * 0.22);
    return {
      ...observation,
      visibilityM: visibilityFor(index, observation.visibilityM),
    };
  });
  return {
    severity: Object.fromEntries(observations.map((item) => {
      const fogBelt = HUB_BY_ID[item.hubId].fogBelt;
      return [item.hubId, fogBelt ? severity : Math.round(severity * 0.22)];
    })) as Record<HubId, number>,
    visibility: visibilityMap(observations),
  };
}

function visibilityFor(severity: number, current: number): number {
  if (severity >= 85) return Math.min(current, 40);
  if (severity >= 68) return Math.min(current, 120);
  if (severity >= 48) return Math.min(current, 400);
  if (severity >= 28) return Math.min(current, 1500);
  return Math.max(current, 6000);
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
