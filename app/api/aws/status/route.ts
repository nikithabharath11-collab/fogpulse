import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getAwsLedger } from "@/lib/engine";

interface LocalStackEvidence {
  environment: string;
  simulate: {
    engine: string;
    strands: boolean;
    originalSurvival: number;
    rerouteSurvival: number;
    archive: { status: string; bucket: string; key: string };
    trace: Array<{ agent: string; tool: string; detail: string }>;
  };
}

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

  let localstack: LocalStackEvidence | null = null;
  try {
    localstack = JSON.parse(
      await readFile(path.join(process.cwd(), "submission", "evidence", "localstack-simulate.json"), "utf8"),
    ) as LocalStackEvidence;
  } catch {
    localstack = null;
  }

  return NextResponse.json({
    // Region of the deployed FogPulse CloudFormation stack, not the host runtime's AWS_REGION.
    region: "ap-south-1",
    // The public website does not call the AWS API; it runs its simulation locally.
    awsApiConfigured: false,
    endpoint: null,
    liveDeployment: {
      deployed: true,
      stackName: "fogpulse",
      region: "ap-south-1",
      apiId: "ei7343idy5",
      publicReadOnlyEndpoints: [
        {
          label: "AWS API (live, read-only)",
          url: "https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod",
        },
        {
          label: "AWS telemetry, severe fog (live, read-only)",
          url: "https://ei7343idy5.execute-api.ap-south-1.amazonaws.com/prod/telemetry?mode=severe",
        },
      ],
      note: "GET / and GET /telemetry open without an API key. The POST endpoints still require an API key.",
    },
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
    localstack,
    execution: {
      publicApp: "The published app runs the TypeScript engine. Its AWS ledger is a simulated contract trace.",
      liveAws:
        "Separately, the FogPulse SAM stack is deployed in a live AWS account in ap-south-1 (Mumbai). Its read-only endpoints are public.",
      localstack: localstack
        ? "A SAM stack was deployed to LocalStack. API Gateway, Lambda, DynamoDB, and S3 executed there. Unauthenticated calls were rejected."
        : "LocalStack execution evidence is not packaged with this build.",
    },
  });
}
