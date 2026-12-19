import { NextResponse } from "next/server";
import { runSimulation } from "@/lib/engine";
import { isHubId } from "@/lib/hubs";
import type { HubId, SimulationRequest, WeatherMode } from "@/lib/types";

export const dynamic = "force-dynamic";

const MODES: WeatherMode[] = ["live", "fallback", "severe"];

export async function POST(request: Request) {
  let body: SimulationRequest;
  try {
    body = (await request.json()) as SimulationRequest;
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const weatherMode = MODES.includes(body.weatherMode) ? body.weatherMode : "live";
  const overrides: Partial<Record<HubId, number>> = {};
  if (body.severityOverrides) {
    for (const [hub, value] of Object.entries(body.severityOverrides)) {
      if (isHubId(hub) && typeof value === "number" && Number.isFinite(value)) {
        overrides[hub] = Math.max(0, Math.min(100, value));
      }
    }
  }

  const payload: SimulationRequest = {
    weatherMode,
    trials: typeof body.trials === "number" ? body.trials : 800,
    seed: typeof body.seed === "number" ? body.seed : undefined,
    severityOverrides: overrides,
    tripId: typeof body.tripId === "string" ? body.tripId.slice(0, 40) : "del-cnb-blr",
    origin: body.origin && isHubId(body.origin) ? body.origin : undefined,
    destination: body.destination && isHubId(body.destination) ? body.destination : undefined,
    via: body.via && isHubId(body.via) ? body.via : "",
    date: typeof body.date === "string" ? body.date.slice(0, 12) : undefined,
    hourIst: typeof body.hourIst === "number" ? body.hourIst : 6,
  };

  const awsApi = process.env.AWS_API_URL;
  if (awsApi) {
    try {
      const upstream = await fetch(`${awsApi.replace(/\/$/, "")}/simulate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000),
      });
      if (upstream.ok) {
        const data = await upstream.json();
        return NextResponse.json({ ...data, engine: "aws-sam" });
      }
    } catch {
      // Fall through to the local engine so the published app stays usable.
    }
  }

  try {
    const result = await runSimulation(payload);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Simulation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
