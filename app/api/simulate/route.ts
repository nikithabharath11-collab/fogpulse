import { NextResponse } from "next/server";
import { runSimulation } from "@/lib/engine";
import { allowSimulation, simulationClientKey } from "@/lib/rateLimit";
import { MAX_SIMULATE_BODY_BYTES, parseSimulateBody } from "@/lib/simulateRequest";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!allowSimulation(simulationClientKey(request))) {
    return NextResponse.json({ error: "Too many simulation requests. Try again in a minute." }, { status: 429 });
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_SIMULATE_BODY_BYTES) {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  }

  const raw = await request.text();
  const parsed = parseSimulateBody(raw);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  // Public demo traffic stays on the in-process engine. Anonymous callers never
  // reach API Gateway, Lambda, DynamoDB, or S3, even if AWS_API_URL is set.
  try {
    const result = await runSimulation(parsed.payload);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Simulation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
