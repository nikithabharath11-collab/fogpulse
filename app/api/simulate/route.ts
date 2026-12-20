import { NextResponse } from "next/server";
import { rememberBrief } from "@/lib/brief";
import { runSimulation } from "@/lib/engine";
import { allowSimulation } from "@/lib/rateLimit";
import { MAX_SIMULATE_BODY_BYTES, parseSimulateBody } from "@/lib/simulateRequest";
import { newVisitorId, readVisitorId, requestIsSecure, visitorCookie } from "@/lib/visitor";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const visitorId = readVisitorId(request) ?? newVisitorId();
  const headers = { "set-cookie": visitorCookie(visitorId, requestIsSecure(request)) };

  if (!allowSimulation(visitorId)) {
    return NextResponse.json(
      { error: "Too many simulation requests. Try again in a minute." },
      { status: 429, headers },
    );
  }

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_SIMULATE_BODY_BYTES) {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers });
  }

  const raw = await request.text();
  const parsed = parseSimulateBody(raw);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status, headers });
  }

  // Public demo traffic stays on the in-process engine. Anonymous callers never
  // reach API Gateway, Lambda, DynamoDB, or S3, even if AWS_API_URL is set.
  try {
    const result = await runSimulation(parsed.payload);
    rememberBrief(visitorId, result);
    return NextResponse.json(result, { headers });
  } catch (error) {
    console.error("FogPulse simulation failed", error);
    return NextResponse.json({ error: "Simulation failed." }, { status: 500, headers });
  }
}
