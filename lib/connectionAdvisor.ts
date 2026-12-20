import { formatClock, getCorridor, getService } from "./graph";
import { sampleLegDelay } from "./monteCarlo";
import { mulberry32 } from "./rng";
import type { HubId, Service, TravelMode } from "./types";

export type DelayUpdateStatus = "fresh" | "stale" | "missing";
export type ConnectionDecision = "keep" | "risk" | "switch";

export const ALERT_SURVIVAL = 0.7;
export const KEEP_SURVIVAL = 0.75;
export const RISK_SURVIVAL = 0.4;

export interface ConnectionAdviceInput {
  leg1ServiceId: string;
  leg2ServiceId: string;
  observedDelayMin: number | null;
  delayAgeMin: number | null;
  transferMin: number;
  severity: Record<HubId, number>;
  visibility: Record<HubId, number>;
  trials?: number;
  seed?: number;
}

export interface NextServiceAdvice {
  serviceId: string;
  name: string;
  from: HubId;
  to: HubId;
  mode: TravelMode;
  scheduledDeparture: string;
  expectedDeparture: string;
  expectedDepartureMin: number;
}

export interface ConfidenceCase {
  status: DelayUpdateStatus;
  survivalProbability: number;
  confidence: number;
}

export interface ConnectionAdvice {
  decision: ConnectionDecision;
  decisionLabel: string;
  survivalProbability: number;
  confidence: number;
  alert: boolean;
  alertThreshold: number;
  slackMin: number;
  transferMin: number;
  transferLowMin: number;
  transferHighMin: number;
  leg1DelayP50: number;
  leg1DelayP90: number;
  updateStatus: DelayUpdateStatus;
  reasoning: string[];
  nextService: NextServiceAdvice | null;
  confidenceCases: ConfidenceCase[];
}

export function adviseConnection(input: ConnectionAdviceInput): ConnectionAdvice {
  const leg1 = requireService(input.leg1ServiceId);
  const leg2 = requireService(input.leg2ServiceId);
  if (leg1.to !== leg2.from) {
    throw new Error("The second leg must depart from the first leg's arrival hub.");
  }

  const transferMin = clamp(Math.round(input.transferMin), 10, 240);
  const status = updateStatus(input.observedDelayMin, input.delayAgeMin);
  const trials = Math.max(200, Math.min(800, input.trials ?? 500));
  const seed = input.seed ?? 24122026;
  const scored = scoreConnection(leg1, leg2, input, status, transferMin, trials, seed);
  const confidenceCases = (["fresh", "stale", "missing"] as DelayUpdateStatus[]).map((candidate) => {
    const run = candidate === status
      ? scored
      : scoreConnection(leg1, leg2, input, candidate, transferMin, trials, seed + 17);
    return {
      status: candidate,
      survivalProbability: run.survival,
      confidence: confidenceFor(candidate, input.delayAgeMin),
    };
  });

  const decision = decide(scored.survival, scored.slackMin);
  const nextService = findNextService(leg1, leg2, scored.readyP50, input.severity, input.visibility, seed);
  const reasoning = buildReasoning({
    leg1,
    leg2,
    status,
    input,
    transferMin,
    scored,
    decision,
    nextService,
    confidenceCases,
  });

  return {
    decision,
    decisionLabel: labelFor(decision),
    survivalProbability: scored.survival,
    confidence: confidenceFor(status, input.delayAgeMin),
    alert: scored.survival < ALERT_SURVIVAL,
    alertThreshold: ALERT_SURVIVAL,
    slackMin: scored.slackMin,
    transferMin,
    transferLowMin: Math.max(10, transferMin - 10),
    transferHighMin: transferMin + 15,
    leg1DelayP50: scored.delayP50,
    leg1DelayP90: scored.delayP90,
    updateStatus: status,
    reasoning,
    nextService,
    confidenceCases,
  };
}

function scoreConnection(
  leg1: Service,
  leg2: Service,
  input: ConnectionAdviceInput,
  status: DelayUpdateStatus,
  transferMin: number,
  trials: number,
  seed: number,
): { survival: number; slackMin: number; delayP50: number; delayP90: number; readyP50: number } {
  const rand = mulberry32(seed);
  const delays: number[] = [];
  let survived = 0;

  for (let trial = 0; trial < trials; trial += 1) {
    const delay = arrivalDelay(rand, leg1, input, status);
    const transfer = sampleTransfer(rand, transferMin);
    const ready = leg1.arrMin + leg1.dayOffset * 1440 + delay + transfer;
    delays.push(delay);
    const second = sampleLegDelay(
      rand,
      leg2.mode,
      leg2.from,
      leg2.to,
      leg2.depMin,
      input.severity,
      input.visibility,
    );
    if (ready <= leg2.depMin + leg2.dayOffset * 1440 && !second.cancelled) survived += 1;
  }

  delays.sort((a, b) => a - b);
  const delayP50 = percentile(delays, 0.5);
  const delayP90 = percentile(delays, 0.9);
  const readyP50 = leg1.arrMin + leg1.dayOffset * 1440 + delayP50 + transferMin;
  const slackMin = leg2.depMin - (leg1.arrMin + delayP50 + transferMin);
  return { survival: survived / trials, slackMin, delayP50, delayP90, readyP50 };
}

function arrivalDelay(
  rand: () => number,
  leg1: Service,
  input: ConnectionAdviceInput,
  status: DelayUpdateStatus,
): number {
  const modeled = sampleLegDelay(
    rand,
    leg1.mode,
    leg1.from,
    leg1.to,
    leg1.depMin,
    input.severity,
    input.visibility,
  );
  const fogDelay = modeled.cancelled ? 240 : modeled.delayMin;
  if (status === "missing" || input.observedDelayMin === null) return fogDelay;

  const observed = Math.max(0, input.observedDelayMin);
  const residual = Math.round(fogDelay * 0.22);
  if (status === "fresh") return observed + residual;

  const age = Math.max(0, input.delayAgeMin ?? 25);
  const growth = Math.round(Math.min(90, age * 0.7) * (0.45 + 0.55 * fogFactor(leg1, input)));
  return observed + growth + residual;
}

function sampleTransfer(rand: () => number, transferMin: number): number {
  const swing = -10 + Math.floor(rand() * 26);
  return Math.max(10, transferMin + swing);
}

function findNextService(
  leg1: Service,
  leg2: Service,
  readyAbs: number,
  severity: Record<HubId, number>,
  visibility: Record<HubId, number>,
  seed: number,
): NextServiceAdvice | null {
  const sameCorridor = getCorridor(leg2.from, leg2.to, leg2.mode)?.services ?? [];
  const onward = sameCorridor
    .filter((service) => service.id !== leg2.id && service.depMin >= readyAbs)
    .sort((a, b) => a.depMin - b.depMin);
  const fallback = onward[0] ?? earliestOnward(leg2.from, leg2.to, readyAbs, leg2.id);
  if (!fallback) return null;

  const rand = mulberry32(seed + 91);
  const samples: number[] = [];
  for (let i = 0; i < 200; i += 1) {
    const sample = sampleLegDelay(rand, fallback.mode, fallback.from, fallback.to, fallback.depMin, severity, visibility);
    samples.push(sample.cancelled ? 180 : sample.delayMin);
  }
  samples.sort((a, b) => a - b);
  const delay = percentile(samples, 0.5);
  return {
    serviceId: fallback.id,
    name: fallback.name,
    from: fallback.from,
    to: fallback.to,
    mode: fallback.mode,
    scheduledDeparture: formatClock(fallback.depMin),
    expectedDeparture: formatClock(fallback.depMin + delay),
    expectedDepartureMin: fallback.depMin + delay,
  };
}

function earliestOnward(from: HubId, destination: HubId, readyAbs: number, excludeId: string): Service | null {
  const direct = (getCorridor(from, destination, "rail")?.services ?? [])
    .concat(getCorridor(from, destination, "flight")?.services ?? [])
    .filter((service) => service.id !== excludeId && service.depMin + service.dayOffset * 1440 >= readyAbs)
    .sort((a, b) => a.depMin - b.depMin);
  if (direct[0]) return direct[0];

  const bridges = ["DEL", "LKO", "CNB"] as HubId[];
  const options: Service[] = [];
  for (const hub of bridges) {
    if (hub === from) continue;
    for (const mode of ["rail", "flight"] as TravelMode[]) {
      for (const service of getCorridor(from, hub, mode)?.services ?? []) {
        if (service.depMin >= readyAbs) options.push(service);
      }
    }
  }
  options.sort((a, b) => a.depMin - b.depMin || a.id.localeCompare(b.id));
  return options[0] ?? null;
}

function buildReasoning(args: {
  leg1: Service;
  leg2: Service;
  status: DelayUpdateStatus;
  input: ConnectionAdviceInput;
  transferMin: number;
  scored: { survival: number; slackMin: number; delayP50: number; delayP90: number };
  decision: ConnectionDecision;
  nextService: NextServiceAdvice | null;
  confidenceCases: ConfidenceCase[];
}): string[] {
  const fresh = args.confidenceCases.find((item) => item.status === "fresh");
  const missing = args.confidenceCases.find((item) => item.status === "missing");
  const stale = args.confidenceCases.find((item) => item.status === "stale");
  const lines = [
    `${args.leg1.name} is scheduled into ${args.leg1.to} at ${formatClock(args.leg1.arrMin)}. The Monte Carlo fog model puts the arrival delay at P50 ${args.scored.delayP50} min and P90 ${args.scored.delayP90} min.`,
    `Platform or terminal change is ${args.transferMin} min, and the advisor varies that walk from ${Math.max(10, args.transferMin - 10)} to ${args.transferMin + 15} min because the transfer time is not fixed.`,
    `Scheduled slack before ${args.leg2.name} is ${args.scored.slackMin} min after the P50 delay and the stated transfer. Connection survival is ${(args.scored.survival * 100).toFixed(1)}%.`,
    `Alert threshold: raise an alert when survival falls below ${(ALERT_SURVIVAL * 100).toFixed(0)}%. This connection is ${args.scored.survival < ALERT_SURVIVAL ? "below" : "above"} that line.`,
  ];

  if (args.status === "missing") {
    lines.push("The delay update is missing, so the advisor uses the full fog delay distribution and lowers confidence.");
  } else if (args.status === "stale") {
    lines.push(`The delay update is ${args.input.delayAgeMin ?? 25} min old. Stale boards understate fog growth, so the advisor adds catch-up delay and lowers confidence.`);
  } else {
    lines.push(`The delay update is fresh at ${args.input.observedDelayMin} min, so remaining uncertainty is only the rest of the run.`);
  }

  if (fresh && missing && stale) {
    lines.push(
      `Confidence is ${(fresh.confidence * 100).toFixed(0)}% with a fresh update, ${(stale.confidence * 100).toFixed(0)}% when that update is stale, and ${(missing.confidence * 100).toFixed(0)}% when the update is missing.`,
    );
  }

  if (args.decision === "switch" && args.nextService) {
    lines.push(
      `Switch to ${args.nextService.name} (${args.nextService.serviceId}), expected departure ${args.nextService.expectedDeparture} IST.`,
    );
  } else if (args.decision === "risk") {
    lines.push("Keep watching the connection. Survival is too close to the alert line to treat the planned second leg as safe.");
  } else {
    lines.push("The planned connection still clears the transfer and the fog uncertainty often enough to keep it.");
  }
  return lines;
}

function decide(survival: number, slackMin: number): ConnectionDecision {
  if (survival >= KEEP_SURVIVAL && slackMin >= 15) return "keep";
  if (survival >= RISK_SURVIVAL) return "risk";
  return "switch";
}

function labelFor(decision: ConnectionDecision): string {
  if (decision === "keep") return "Keep the connection";
  if (decision === "risk") return "Connection at risk";
  return "Switch to the next available service";
}

function updateStatus(delay: number | null, age: number | null): DelayUpdateStatus {
  if (delay === null || !Number.isFinite(delay)) return "missing";
  if (age === null || !Number.isFinite(age) || age > 10) return "stale";
  return "fresh";
}

function confidenceFor(status: DelayUpdateStatus, age: number | null): number {
  if (status === "fresh") return 0.86;
  if (status === "missing") return 0.42;
  const staleAge = Math.max(11, age ?? 25);
  return Math.max(0.35, Math.round((0.86 - staleAge / 120) * 100) / 100);
}

function fogFactor(leg1: Service, input: ConnectionAdviceInput): number {
  const severity = Math.max(input.severity[leg1.from] ?? 0, input.severity[leg1.to] ?? 0);
  return Math.max(0.2, Math.min(1, severity / 100));
}

function requireService(serviceId: string): Service {
  const service = getService(serviceId);
  if (!service) throw new Error(`Unknown service ${serviceId}`);
  return service;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
