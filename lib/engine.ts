import { applySeverityOverrides, assessHub, severityMap } from "./fogPhysics";
import { simulateNetwork, simulateTrip, visibilityMap, clampTrials, DEFAULT_SEED } from "./monteCarlo";
import { customTrip, findTrip, FESTIVE_TRIPS } from "./trips";
import { isHubId } from "./hubs";
import { loadWeather } from "./weather";
import type {
  AwsLedgerEntry,
  FestiveTrip,
  HubId,
  ReroutePlan,
  SimulationRequest,
  SimulationResponse,
  TraceStep,
  WeatherMode,
} from "./types";

const ledger: AwsLedgerEntry[] = [];

export function getAwsLedger(): AwsLedgerEntry[] {
  return ledger.slice(-40).reverse();
}

export async function runSimulation(request: SimulationRequest): Promise<SimulationResponse> {
  const started = Date.now();
  const runId = `fp-${started.toString(36)}`;
  const weatherMode: WeatherMode = request.weatherMode ?? "live";
  const trials = clampTrials(request.trials);
  const seed = request.seed ?? DEFAULT_SEED;
  const trace: TraceStep[] = [];

  const weatherStarted = Date.now();
  const weather = await loadWeather(weatherMode);
  pushTrace(trace, {
    agent: "Fog Physics Analyst",
    tool: "fetch_hub_telemetry",
    status: weather.fallback ? "fallback" : "ok",
    detail: `${weather.source}. ${weather.observations.length} hubs.`,
    durationMs: Date.now() - weatherStarted,
    aws: { service: "Open-Meteo", action: "GET current weather", resource: "api.open-meteo.com" },
  });
  pushTrace(trace, {
    agent: "Orchestrator",
    tool: "lambda_invoke",
    status: "ok",
    detail: "Telemetry ingestion Lambda would refresh FogPulseCorridors from the same Open-Meteo payload.",
    durationMs: 4,
    aws: { service: "Lambda", action: "Invoke", resource: "fogpulse-telemetry" },
  });

  const fogStarted = Date.now();
  const physics = weather.observations.map(assessHub);
  const fog = applySeverityOverrides(physics, request.severityOverrides);
  const severity = severityMap(fog);
  const visibility = visibilityMap(weather.observations);
  if (request.severityOverrides) {
    for (const [hub, value] of Object.entries(request.severityOverrides)) {
      if (isHubId(hub) && typeof value === "number") {
        visibility[hub] = visibilityFromSeverity(value, visibility[hub]);
      }
    }
  }
  if (weatherMode === "severe") {
    for (const observation of weather.observations) visibility[observation.hubId] = observation.visibilityM;
  }

  const dense = fog.filter((item) => item.index >= 68).length;
  pushTrace(trace, {
    agent: "Fog Physics Analyst",
    tool: "compute_radiation_fog_index",
    status: "ok",
    detail: `Radiation Fog Severity Index computed for 12 hubs. ${dense} hubs are in dense or zero-visibility fog.`,
    durationMs: Date.now() - fogStarted,
  });

  recordLedger("Lambda", "Invoke", "fogpulse-telemetry", "Ingested hub telemetry and fog indices.");
  recordLedger("DynamoDB", "PutItem", "FogPulseCorridors", `Wrote LATEST fog snapshot for run ${runId}.`);
  pushTrace(trace, {
    agent: "Fog Physics Analyst",
    tool: "dynamodb_put_fog_snapshot",
    status: "ok",
    detail: "Persisted per-hub fog indices to FogPulseCorridors.",
    durationMs: 6,
    aws: { service: "DynamoDB", action: "PutItem", resource: "FogPulseCorridors" },
  });

  const cascadeStarted = Date.now();
  const networkTrials = Math.min(trials, 400);
  const network = simulateNetwork(severity, visibility, networkTrials, seed);
  pushTrace(trace, {
    agent: "Cascade Graph Simulator",
    tool: "run_monte_carlo_cascade",
    status: "ok",
    detail: `${networkTrials} trials across ${network.corridors.length} directed corridors. Network P50 ${network.networkDelay.p50} min, P90 ${network.networkDelay.p90} min.`,
    durationMs: Date.now() - cascadeStarted,
    aws: { service: "Lambda", action: "Invoke", resource: "fogpulse-cascade" },
  });
  recordLedger("Lambda", "Invoke", "fogpulse-cascade", `Monte Carlo cascade, ${networkTrials} trials.`);

  const trip = resolveTrip(request);
  let tripResult = null;
  let reroute: ReroutePlan | null = null;
  const alternates: ReroutePlan[] = [];

  if (trip) {
    const tripStarted = Date.now();
    tripResult = simulateTrip(trip.id, trip.label, trip.legs, severity, visibility, trials, seed);
    pushTrace(trace, {
      agent: "Cascade Graph Simulator",
      tool: "score_connection_survival",
      status: "ok",
      detail: `${trip.label}: connection survival ${(tripResult.connectionSurvival * 100).toFixed(1)}% over ${trials} trials. Delay P50 ${tripResult.delay.p50} / P90 ${tripResult.delay.p90} min.`,
      durationMs: Date.now() - tripStarted,
    });

    const rerouteStarted = Date.now();
    for (const alternate of trip.alternates) {
      const simulation = simulateTrip(alternate.id, alternate.label, alternate.legs, severity, visibility, trials, seed + 91);
      alternates.push({
        id: alternate.id,
        label: alternate.label,
        rationale: alternate.rationale,
        legs: alternate.legs,
        simulation,
        survivalLift: simulation.connectionSurvival - tripResult.connectionSurvival,
      });
    }
    alternates.sort((a, b) => b.simulation.connectionSurvival - a.simulation.connectionSurvival || a.simulation.delay.p50 - b.simulation.delay.p50);
    reroute = alternates[0] ?? null;

    pushTrace(trace, {
      agent: "Festive Rerouting Agent",
      tool: "rank_multimodal_reroutes",
      status: "ok",
      detail: reroute
        ? `Best plan: ${reroute.label}. Survival ${(reroute.simulation.connectionSurvival * 100).toFixed(1)}% (${formatLift(reroute.survivalLift)}).`
        : "No alternate corridor improved the planned itinerary.",
      durationMs: Date.now() - rerouteStarted,
      aws: { service: "Lambda", action: "Invoke", resource: "fogpulse-strands-rerouter" },
    });
    recordLedger("Lambda", "Invoke", "fogpulse-strands-rerouter", "Strands multi-agent reroute completed.");
  }

  const snapshotKey = `snapshots/${new Date().toISOString().slice(0, 10)}/${runId}.json`;
  recordLedger("S3", "PutObject", snapshotKey, "Archived Monte Carlo snapshot.");
  recordLedger("API Gateway", "POST", "/simulate", "Returned cascade, survival, and reroute payload.");
  pushTrace(trace, {
    agent: "Festive Rerouting Agent",
    tool: "s3_archive_snapshot",
    status: "ok",
    detail: `Snapshot written to s3://fogpulse-simulation-snapshots/${snapshotKey}.`,
    durationMs: 8,
    aws: { service: "S3", action: "PutObject", resource: snapshotKey },
  });
  pushTrace(trace, {
    agent: "Orchestrator",
    tool: "dynamodb_get_corridor",
    status: "ok",
    detail: "Read back corridor delay items for the operations view.",
    durationMs: 5,
    aws: { service: "DynamoDB", action: "GetItem", resource: "FogPulseCorridors" },
  });
  recordLedger("DynamoDB", "GetItem", "FogPulseCorridors", "Read LATEST corridor delay items.");

  return {
    runId,
    generatedAt: new Date().toISOString(),
    engine: "node-local",
    weatherMode,
    weatherSource: weather.source,
    weather: weather.observations,
    fog,
    corridors: network.corridors,
    bottlenecks: network.bottlenecks,
    networkDelay: network.networkDelay,
    trip: tripResult,
    reroute,
    alternates,
    trace,
    awsLedger: getAwsLedger(),
    trials,
    seed,
  };
}

function resolveTrip(request: SimulationRequest): FestiveTrip | null {
  if (request.tripId) {
    const found = findTrip(request.tripId);
    if (found) return found;
  }
  if (request.origin && request.destination && isHubId(request.origin) && isHubId(request.destination)) {
    const via = request.via && isHubId(request.via) ? request.via : undefined;
    const featured = FESTIVE_TRIPS.find(
      (trip) => trip.origin === request.origin && trip.destination === request.destination && trip.via === via,
    );
    if (featured) return featured;
    return customTrip(request.origin, request.destination, via, request.date ?? "2026-12-24");
  }
  return findTrip("del-cnb-blr") ?? null;
}

function visibilityFromSeverity(severity: number, current: number): number {
  if (severity >= 85) return Math.min(current, 40);
  if (severity >= 68) return Math.min(current, 120);
  if (severity >= 48) return Math.min(current, 400);
  return current;
}

function pushTrace(trace: TraceStep[], step: Omit<TraceStep, "id">) {
  trace.push({ ...step, id: `t-${trace.length + 1}` });
}

function recordLedger(
  service: AwsLedgerEntry["service"],
  action: string,
  resource: string,
  detail: string,
) {
  ledger.push({
    id: `aws-${Date.now()}-${ledger.length}`,
    at: new Date().toISOString(),
    service,
    action,
    resource,
    mode: "simulated-contract",
    detail,
  });
  if (ledger.length > 80) ledger.splice(0, ledger.length - 80);
}

function formatLift(lift: number): string {
  const points = Math.round(lift * 1000) / 10;
  return `${points >= 0 ? "+" : ""}${points} pts`;
}
