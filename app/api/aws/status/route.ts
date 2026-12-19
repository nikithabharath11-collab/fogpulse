import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getAwsLedger } from "@/lib/engine";

export const dynamic = "force-dynamic";

export async function GET() {
  let template = "";
  let strands = "";
  try {
    template = await readFile(path.join(process.cwd(), "infrastructure", "template.yaml"), "utf8");
  } catch {
    template = "SAM template is packaged at infrastructure/template.yaml.";
  }
  try {
    strands = await readFile(path.join(process.cwd(), "backend", "agents", "strands_orchestrator.py"), "utf8");
  } catch {
    strands = "Strands orchestrator is packaged at backend/agents/strands_orchestrator.py.";
  }

  return NextResponse.json({
    region: process.env.AWS_REGION || "ap-south-1",
    awsApiConfigured: Boolean(process.env.AWS_API_URL),
    endpoint: process.env.AWS_ENDPOINT_URL || null,
    stack: [
      { service: "Amazon API Gateway", role: "REST front door for /telemetry, /simulate, /reroute, /snapshot" },
      { service: "AWS Lambda", role: "Telemetry ingestion, Monte Carlo cascade, Strands rerouter, S3 archiver" },
      { service: "Amazon DynamoDB", role: "FogPulseCorridors stores latest hub fog and corridor delay items" },
      { service: "Amazon S3", role: "fogpulse-simulation-snapshots archives each Monte Carlo run" },
      { service: "AWS SAM", role: "Infrastructure as code for ap-south-1 or LocalStack" },
      { service: "AWS Strands Agents", role: "Fog Physics Analyst → Cascade Graph Simulator → Festive Rerouting Agent" },
      { service: "LocalStack", role: "Local Lambda, API Gateway, DynamoDB, and S3 for a $0 rehearsal" },
    ],
    ledger: getAwsLedger(),
    template,
    strands,
  });
}
