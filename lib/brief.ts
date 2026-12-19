import type { SimulationResponse } from "./types";

/** Exact object archived to s3://fogpulse-simulation-snapshots/<key>. */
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

let lastBrief: SurvivalBrief | null = null;

export function rememberBrief(result: SimulationResponse): SurvivalBrief {
  lastBrief = {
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
  return lastBrief;
}

export function getLastBrief(): SurvivalBrief | null {
  return lastBrief;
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
    `S3 object: s3://${brief.bucket}/${brief.key}`,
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
