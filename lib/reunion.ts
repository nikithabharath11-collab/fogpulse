import { getService } from "./graph";
import { plannedSchedule, sampleLegDelay } from "./monteCarlo";
import { mulberry32 } from "./rng";
import type { HubId, TripLeg } from "./types";

export interface ReunionTraveler {
  id: string;
  name: string;
  origin: HubId;
  planned: TripLeg[];
  coordinated: TripLeg[];
}

export interface TravelerArrival {
  id: string;
  name: string;
  origin: HubId;
  serviceIds: string[];
  onTimeProbability: number;
  arrivalP50: number;
  arrivalP90: number;
  plannedArrivalMin: number;
}

export interface ReunionResult {
  destination: HubId;
  targetLabel: string;
  targetMin: number;
  trials: number;
  jointArrivalProbability: number;
  coordinatedJointProbability: number;
  jointLift: number;
  bottleneckTravelerId: string;
  travelers: TravelerArrival[];
  coordinated: TravelerArrival[];
  rationale: string;
}

export const DEFAULT_REUNION = {
  destination: "DEL" as HubId,
  targetMin: 20 * 60,
  targetLabel: "Christmas Eve 20:00 IST",
  travelers: [
    {
      id: "blr",
      name: "Bengaluru family",
      origin: "BLR" as HubId,
      planned: [{ from: "BLR" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "6E-4418", transferMin: 0 }],
      coordinated: [{ from: "BLR" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "6E-2134-R", transferMin: 0 }],
    },
    {
      id: "bom",
      name: "Mumbai family",
      origin: "BOM" as HubId,
      planned: [{ from: "BOM" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "AI-665-R", transferMin: 0 }],
      coordinated: [{ from: "BOM" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "6E-201-R", transferMin: 0 }],
    },
    {
      id: "ccu",
      name: "Kolkata family",
      origin: "CCU" as HubId,
      planned: [{ from: "CCU" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "6E-5520", transferMin: 0 }],
      coordinated: [{ from: "CCU" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "AI-402-R", transferMin: 0 }],
    },
    {
      id: "lko",
      name: "Lucknow family",
      origin: "LKO" as HubId,
      planned: [{ from: "LKO" as HubId, to: "DEL" as HubId, mode: "flight" as const, serviceId: "AI-411-R", transferMin: 0 }],
      coordinated: [{ from: "LKO" as HubId, to: "DEL" as HubId, mode: "rail" as const, serviceId: "ND-12229", transferMin: 0 }],
    },
  ] satisfies ReunionTraveler[],
};

export function simulateReunion(
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  trials: number,
  seed: number,
  travelers: ReunionTraveler[] = DEFAULT_REUNION.travelers,
  targetMin = DEFAULT_REUNION.targetMin,
): ReunionResult {
  const plannedRun = scoreParty(travelers, "planned", severity, visibility, trials, seed, targetMin);
  const coordinatedRun = scoreParty(travelers, "coordinated", severity, visibility, trials, seed + 77, targetMin);
  const planned = plannedRun.travelers;
  const coordinated = coordinatedRun.travelers;
  const joint = plannedRun.joint;
  const coordinatedJoint = coordinatedRun.joint;
  const bottleneck = [...planned].sort((a, b) => a.onTimeProbability - b.onTimeProbability)[0];

  return {
    destination: DEFAULT_REUNION.destination,
    targetLabel: DEFAULT_REUNION.targetLabel,
    targetMin,
    trials,
    jointArrivalProbability: joint,
    coordinatedJointProbability: coordinatedJoint,
    jointLift: coordinatedJoint - joint,
    bottleneckTravelerId: bottleneck.id,
    travelers: planned,
    coordinated,
    rationale:
      "Move every traveler onto a morning bank with several hours of slack before 20:00 IST. The Lucknow regional flight is the usual bottleneck because Amausi has no CAT III, so the dawn rail arrival is the coordinated replacement.",
  };
}

function scoreParty(
  travelers: ReunionTraveler[],
  plan: "planned" | "coordinated",
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  trials: number,
  seed: number,
  targetMin: number,
): { travelers: TravelerArrival[]; joint: number } {
  const schedules = travelers.map((traveler) => plannedSchedule(traveler[plan]));
  const arrivals = travelers.map(() => [] as number[]);
  const onTime = travelers.map(() => 0);
  let joint = 0;

  for (let trial = 0; trial < trials; trial += 1) {
    const rand = mulberry32(seed + trial * 19);
    let allOnTime = true;
    schedules.forEach((schedule, index) => {
      const arrival = runArrival(schedule, severity, visibility, rand);
      const ok = arrival !== null && arrival <= targetMin;
      if (ok) onTime[index] += 1;
      else allOnTime = false;
      arrivals[index].push(arrival ?? 36 * 60);
    });
    if (allOnTime) joint += 1;
  }

  return {
    joint: joint / trials,
    travelers: travelers.map((traveler, index) => {
      const sorted = [...arrivals[index]].sort((a, b) => a - b);
      return {
        id: traveler.id,
        name: traveler.name,
        origin: traveler.origin,
        serviceIds: traveler[plan].map((leg) => leg.serviceId),
        onTimeProbability: onTime[index] / trials,
        arrivalP50: sorted[Math.max(0, Math.ceil(0.5 * sorted.length) - 1)],
        arrivalP90: sorted[Math.max(0, Math.ceil(0.9 * sorted.length) - 1)],
        plannedArrivalMin: schedules[index][schedules[index].length - 1]?.arrAbs ?? 0,
      };
    }),
  };
}

function runArrival(
  schedule: ReturnType<typeof plannedSchedule>,
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  rand: () => number,
): number | null {
  let arrivalAbs = 0;
  for (let index = 0; index < schedule.length; index += 1) {
    const leg = schedule[index];
    const readyAbs = index === 0 ? 0 : arrivalAbs + leg.transferMin;
    const plannedDep = leg.day * 1440 + leg.service.depMin;
    if (index > 0 && plannedDep < readyAbs) return null;
    const sample = sampleLegDelay(
      rand,
      leg.service.mode,
      leg.service.from,
      leg.service.to,
      leg.service.depMin,
      severity,
      visibility,
    );
    if (sample.cancelled) return null;
    arrivalAbs = leg.day * 1440 + leg.service.arrMin + leg.service.dayOffset * 1440 + sample.delayMin;
  }
  return arrivalAbs;
}

export function reunionServiceLabel(serviceId: string): string {
  const service = getService(serviceId);
  if (!service) return serviceId;
  return `${service.name} · ${service.from}→${service.to}`;
}
