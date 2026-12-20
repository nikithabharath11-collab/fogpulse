import type { SimulationResponse } from "./types";

/** Same payload shape the snapshot Lambda archives to s3://fogpulse-simulation-snapshots/<key>. */
export interface SurvivalBrief {
  bucket: "fogpulse-simulation-snapshots";
  key: string;
  contentType: "application/json";
  runId: string;
  generatedAt: string;
  weatherMode: string;
  weatherSource: string;
  hourIst: number;
  safestDepartureWindow: SimulationResponse["safestDepartureWindow"];
  networkDelay: SimulationResponse["networkDelay"];
  trip: SimulationResponse["trip"];
  reroute: SimulationResponse["reroute"];
  reunion: SimulationResponse["reunion"];
  fog: SimulationResponse["fog"];
  bottlenecks: SimulationResponse["bottlenecks"];
  corridors: SimulationResponse["corridors"];
}

const MAX_BRIEFS = 200;
const briefs = new Map<string, SurvivalBrief>();

export function buildBrief(result: SimulationResponse): SurvivalBrief {
  return {
    bucket: "fogpulse-simulation-snapshots",
    key: result.snapshotKey,
    contentType: "application/json",
    runId: result.runId,
    generatedAt: result.generatedAt,
    weatherMode: result.weatherMode,
    weatherSource: result.weatherSource,
    hourIst: result.hourIst,
    safestDepartureWindow: result.safestDepartureWindow,
    networkDelay: result.networkDelay,
    trip: result.trip,
    reroute: result.reroute,
    reunion: result.reunion,
    fog: result.fog,
    bottlenecks: result.bottlenecks,
    corridors: result.corridors,
  };
}

export function rememberBrief(visitorId: string, result: SimulationResponse): SurvivalBrief {
  const brief = buildBrief(result);
  if (briefs.size >= MAX_BRIEFS && !briefs.has(visitorId)) {
    const oldest = briefs.keys().next().value;
    if (oldest) briefs.delete(oldest);
  }
  briefs.delete(visitorId);
  briefs.set(visitorId, brief);
  return brief;
}

export function getBriefForVisitor(visitorId: string | null): SurvivalBrief | null {
  if (!visitorId) return null;
  return briefs.get(visitorId) ?? null;
}

export function resetBriefs(): void {
  briefs.clear();
}

export function briefMarkdown(brief: SurvivalBrief): string {
  const trip = brief.trip;
  const reroute = brief.reroute;
  const reunion = brief.reunion;
  return [
    "# FogPulse Travel Survival Brief",
    "",
    `Run: ${brief.runId}`,
    `Generated: ${brief.generatedAt}`,
    `Snapshot key: ${brief.key}`,
    `This public export was not uploaded to S3. The SAM snapshot Lambda archives the same payload shape to s3://${brief.bucket}/${brief.key} when that stack runs.`,
    `Weather: ${brief.weatherSource}`,
    `Clock: ${String(brief.hourIst).padStart(2, "0")}:00 IST`,
    `Safest departure window: ${brief.safestDepartureWindow.label}`,
    `Network delay P50/P90: ${brief.networkDelay.p50} / ${brief.networkDelay.p90} min`,
    "",
    "## Festive connection",
    trip
      ? `Planned survival ${(trip.connectionSurvival * 100).toFixed(1)}%. Reroute survival ${reroute ? (reroute.simulation.connectionSurvival * 100).toFixed(1) : "n/a"}%.`
      : "No single itinerary scored.",
    "",
    "## Family reunion sync",
    `Target: ${reunion.targetLabel} in ${reunion.destination}`,
    `Joint arrival probability: ${(reunion.jointArrivalProbability * 100).toFixed(1)}%`,
    `Coordinated joint probability: ${(reunion.coordinatedJointProbability * 100).toFixed(1)}%`,
    `Bottleneck traveler: ${reunion.bottleneckTravelerId}`,
    reunion.rationale,
    "",
    "## Hub fog",
    ...brief.fog.map((item) => `- ${item.hubId}: ${item.index} (${item.label})`),
    "",
  ].join("\n");
}
