import { HUB_BY_ID } from "./hubs";
import { CORRIDORS, durationOf, getCorridor, getService } from "./graph";
import { lognormal, mean, mulberry32, percentile } from "./rng";
import type {
  Bottleneck,
  CorridorSimulation,
  DelayPercentiles,
  HistogramBin,
  HubId,
  Service,
  TravelMode,
  TripLeg,
  TripSimulation,
  WeatherObservation,
} from "./types";

export const DEFAULT_TRIALS = 800;
export const DEFAULT_SEED = 24122026;
export const MAX_TRIALS = 1500;

export interface DelaySample {
  delayMin: number;
  cancelled: boolean;
}

export function clampTrials(trials: number | undefined): number {
  if (!trials || !Number.isFinite(trials)) return DEFAULT_TRIALS;
  return Math.max(100, Math.min(MAX_TRIALS, Math.round(trials)));
}

/** Radiation fog is a dawn phenomenon and usually lifts through the afternoon. */
export function diurnalFactor(depMin: number): number {
  const hour = (((depMin % 1440) + 1440) % 1440) / 60;
  if (hour >= 4 && hour < 9.5) return 1;
  if (hour >= 9.5 && hour < 12) return 0.72;
  if (hour >= 12 && hour < 16) return 0.52;
  if (hour >= 16 && hour < 22) return 0.38;
  return 0.82;
}

export function railMedianDelay(severity: number): number {
  if (severity < 28) return 8;
  if (severity < 48) return 28;
  if (severity < 68) return 75;
  if (severity < 85) return 170;
  return 290;
}

export function flightMedianDelay(severity: number): number {
  if (severity < 28) return 12;
  if (severity < 48) return 32;
  if (severity < 68) return 85;
  if (severity < 85) return 160;
  return 250;
}

export function sampleLegDelay(
  rand: () => number,
  mode: TravelMode,
  from: HubId,
  to: HubId,
  depMin: number,
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
): DelaySample {
  const raw = Math.max(severity[from] ?? 0, severity[to] ?? 0);
  const effective = raw * diurnalFactor(depMin);
  const vis = Math.min(visibility[from] ?? 10000, visibility[to] ?? 10000);
  const fragileAirport = !HUB_BY_ID[from].catIii || !HUB_BY_ID[to].catIii;

  // Regional airports without CAT III stop departing once visibility collapses.
  // Delhi, Mumbai, Bengaluru, and Kolkata keep a delayed CAT III operation.
  if (mode === "flight" && fragileAirport && (vis < 200 || effective > 78) && rand() < 0.84) {
    return { delayMin: 0, cancelled: true };
  }

  const median = mode === "rail" ? railMedianDelay(effective) : flightMedianDelay(effective);
  const sigma = mode === "rail" ? 0.36 : 0.42;
  const delayMin = Math.round(Math.min(12 * 60, lognormal(rand, Math.max(median, 3), sigma)));
  return { delayMin, cancelled: false };
}

export function simulateCorridor(
  corridorId: string,
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  trials: number,
  seed: number,
  clockMin?: number,
): CorridorSimulation {
  const corridor = CORRIDORS.find((item) => item.id === corridorId);
  if (!corridor) {
    throw new Error(`Unknown corridor ${corridorId}`);
  }
  const service = corridor.services[0];
  const depMin = clockMin ?? service.depMin;
  const rand = mulberry32(seed ^ hash(corridorId));
  const delays: number[] = [];
  let disrupted = 0;
  for (let i = 0; i < trials; i += 1) {
    const sample = sampleLegDelay(rand, corridor.mode, corridor.from, corridor.to, depMin, severity, visibility);
    const delay = sample.cancelled ? 360 : sample.delayMin;
    delays.push(delay);
    if (sample.cancelled || delay >= 45) disrupted += 1;
  }
  delays.sort((a, b) => a - b);
  return {
    corridorId: corridor.id,
    from: corridor.from,
    to: corridor.to,
    mode: corridor.mode,
    name: corridor.name,
    delay: summarize(delays),
    disruptionProbability: disrupted / trials,
  };
}

export function simulateNetwork(
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  trials: number,
  seed: number,
  clockMin?: number,
): { corridors: CorridorSimulation[]; bottlenecks: Bottleneck[]; networkDelay: DelayPercentiles } {
  const corridors = CORRIDORS.map((corridor, index) =>
    simulateCorridor(corridor.id, severity, visibility, trials, seed + index * 17, clockMin),
  );

  const hubDelay = new Map<HubId, number[]>();
  for (const corridor of corridors) {
    for (const hub of [corridor.from, corridor.to]) {
      const list = hubDelay.get(hub) ?? [];
      list.push(corridor.delay.p50);
      hubDelay.set(hub, list);
    }
  }

  const bottlenecks: Bottleneck[] = [...hubDelay.entries()]
    .map(([hubId, delays]) => {
      const expectedDelayMin = Math.round(mean(delays));
      const sev = severity[hubId] ?? 0;
      const score = Math.round(sev * 0.65 + expectedDelayMin * 0.35);
      return {
        hubId,
        name: HUB_BY_ID[hubId].name,
        score,
        severity: sev,
        expectedDelayMin,
        reason:
          sev >= 68
            ? "Dense radiation fog is holding both rail and air departures."
            : expectedDelayMin >= 40
              ? "Downstream corridors are inheriting delay from fog-belt neighbours."
              : "Operating near schedule.",
      };
    })
    .sort((a, b) => b.score - a.score);

  const p50s = corridors.map((corridor) => corridor.delay.p50).sort((a, b) => a - b);
  const p90s = corridors.map((corridor) => corridor.delay.p90).sort((a, b) => a - b);
  return {
    corridors,
    bottlenecks,
    networkDelay: {
      p50: Math.round(percentile(p50s, 50)),
      p90: Math.round(percentile(p90s, 90)),
      mean: Math.round(mean(corridors.map((corridor) => corridor.delay.mean))),
    },
  };
}

interface ResolvedLeg {
  planned: Service;
  transferMin: number;
}

export function resolveTripLegs(legs: TripLeg[]): ResolvedLeg[] {
  return legs.map((leg) => {
    const planned = leg.serviceId ? getService(leg.serviceId) : getCorridor(leg.from, leg.to, leg.mode)?.services[0];
    if (!planned) {
      throw new Error(`No service for ${leg.mode} ${leg.from}→${leg.to}`);
    }
    if (planned.from !== leg.from || planned.to !== leg.to) {
      throw new Error(`Service ${planned.id} does not match ${leg.from}→${leg.to}`);
    }
    return { planned, transferMin: leg.transferMin };
  });
}

export function plannedSchedule(legs: TripLeg[]): Array<{ service: Service; day: number; depAbs: number; arrAbs: number; transferMin: number }> {
  const resolved = resolveTripLegs(legs);
  let day = 0;
  let arrival = 0;
  return resolved.map((leg, index) => {
    let depAbs = day * 1440 + leg.planned.depMin;
    if (index > 0 && depAbs < arrival + leg.transferMin) {
      const overnight = leg.planned.depMin < arrival % 1440;
      if (!overnight) {
        throw new Error(`Infeasible connection onto ${leg.planned.id}`);
      }
      day += 1;
      depAbs = day * 1440 + leg.planned.depMin;
    }
    const arrAbs = day * 1440 + leg.planned.arrMin + leg.planned.dayOffset * 1440;
    const scheduled = { service: leg.planned, day, depAbs, arrAbs, transferMin: leg.transferMin };
    arrival = arrAbs;
    day = Math.floor(arrival / 1440);
    return scheduled;
  });
}

export function plannedArrivalMin(legs: TripLeg[]): number {
  const schedule = plannedSchedule(legs);
  return schedule[schedule.length - 1]?.arrAbs ?? 0;
}

export function simulateTrip(
  tripId: string,
  label: string,
  legs: TripLeg[],
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  trials: number,
  seed: number,
): TripSimulation {
  const schedule = plannedSchedule(legs);
  const plannedArrival = schedule[schedule.length - 1]?.arrAbs ?? 0;
  const rand = mulberry32(seed);
  const delays: number[] = [];
  let survived = 0;
  let reached = 0;
  let missed = 0;

  for (let trial = 0; trial < trials; trial += 1) {
    const outcome = runTrial(schedule, severity, visibility, rand);
    if (outcome.reached) {
      reached += 1;
      delays.push(Math.max(0, outcome.arrivalAbs - plannedArrival));
    } else {
      delays.push(18 * 60);
    }
    if (outcome.connectionSurvived) survived += 1;
    if (outcome.missedPlanned) missed += 1;
  }

  delays.sort((a, b) => a - b);
  return {
    tripId,
    label,
    trials,
    connectionSurvival: survived / trials,
    destinationSurvival: reached / trials,
    delay: summarize(delays),
    histogram: histogram(delays),
    missedConnectionRate: missed / trials,
    plannedArrivalMin: plannedArrival,
  };
}

function runTrial(
  schedule: Array<{ service: Service; day: number; depAbs: number; arrAbs: number; transferMin: number }>,
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  rand: () => number,
): { reached: boolean; connectionSurvived: boolean; missedPlanned: boolean; arrivalAbs: number } {
  let arrivalAbs = 0;
  let missedPlanned = false;

  for (let index = 0; index < schedule.length; index += 1) {
    const leg = schedule[index];
    const readyAbs = index === 0 ? 0 : arrivalAbs + leg.transferMin;
    const plannedDep = leg.day * 1440 + leg.service.depMin;
    if (index > 0 && plannedDep < readyAbs) {
      return { reached: false, connectionSurvived: false, missedPlanned: true, arrivalAbs };
    }

    const sample = sampleLegDelay(
      rand,
      leg.service.mode,
      leg.service.from,
      leg.service.to,
      leg.service.depMin,
      severity,
      visibility,
    );
    if (sample.cancelled) {
      return { reached: false, connectionSurvived: false, missedPlanned: true, arrivalAbs };
    }
    arrivalAbs = leg.day * 1440 + leg.service.arrMin + leg.service.dayOffset * 1440 + sample.delayMin;
  }

  return { reached: true, connectionSurvived: true, missedPlanned, arrivalAbs };
}

/**
 * Recover onto a later service in the same festive travel window:
 * the planned day, plus overnight departures before 06:00 the next morning.
 * A connection that slips to the following afternoon is treated as missed.
 */
function chooseSameDay(planned: Service, plannedDay: number, readyAbs: number): { service: Service; day: number } | null {
  const plannedDep = plannedDay * 1440 + planned.depMin;
  if (plannedDep >= readyAbs) return { service: planned, day: plannedDay };
  return earliestInWindow(planned, plannedDay, readyAbs);
}

function earliestInWindow(planned: Service, plannedDay: number, readyAbs: number): { service: Service; day: number } | null {
  const corridor = getCorridor(planned.from, planned.to, planned.mode);
  if (!corridor) return null;
  const windowEnd = (plannedDay + 1) * 1440 + 6 * 60;
  let best: { service: Service; day: number; depAbs: number } | null = null;
  for (const day of [plannedDay, plannedDay + 1]) {
    for (const service of corridor.services) {
      const depAbs = day * 1440 + service.depMin;
      if (depAbs >= readyAbs && depAbs < windowEnd && (!best || depAbs < best.depAbs)) {
        best = { service, day, depAbs };
      }
    }
  }
  return best ? { service: best.service, day: best.day } : null;
}

function boardSameDay(
  chosen: { service: Service; day: number },
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  rand: () => number,
): { arrivalAbs: number; recovered: boolean } | null {
  let current = chosen;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const sample = sampleLegDelay(
      rand,
      current.service.mode,
      current.service.from,
      current.service.to,
      current.service.depMin,
      severity,
      visibility,
    );
    if (!sample.cancelled) {
      const arrivalAbs =
        current.day * 1440 + current.service.arrMin + current.service.dayOffset * 1440 + sample.delayMin;
      return { arrivalAbs, recovered: attempt > 0 };
    }
    const readyAbs = current.day * 1440 + current.service.depMin + 40;
    const next = earliestInWindow(current.service, chosen.day, readyAbs);
    if (!next) return null;
    current = next;
  }
  return null;
}

function summarize(sorted: number[]): DelayPercentiles {
  return {
    p50: Math.round(percentile(sorted, 50)),
    p90: Math.round(percentile(sorted, 90)),
    mean: Math.round(mean(sorted)),
  };
}

function histogram(sorted: number[]): HistogramBin[] {
  const bins: HistogramBin[] = [];
  for (let start = 0; start < 12 * 60; start += 60) {
    const end = start + 60;
    bins.push({
      startMin: start,
      endMin: end,
      count: sorted.filter((value) => value >= start && value < end).length,
    });
  }
  bins.push({
    startMin: 12 * 60,
    endMin: 13 * 60,
    count: sorted.filter((value) => value >= 12 * 60).length,
  });
  return bins;
}

function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function visibilityMap(observations: WeatherObservation[]): Record<HubId, number> {
  return Object.fromEntries(observations.map((item) => [item.hubId, item.visibilityM])) as Record<HubId, number>;
}

export function durationLabel(service: Service): string {
  return `${durationOf(service)} min`;
}
