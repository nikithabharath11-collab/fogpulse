"use client";

import { useState } from "react";
import type { AwsLedgerEntry, TraceStep } from "@/lib/types";

interface AwsStatus {
  region: string;
  awsApiConfigured: boolean;
  endpoint: string | null;
  stack: Array<{ service: string; role: string }>;
  ledger: AwsLedgerEntry[];
  template: string;
  strands: string;
  execution?: { publicApp: string; liveAws: string; localstack: string };
  localstack?: {
    environment: string;
    simulate: {
      engine: string;
      strands: boolean;
      originalSurvival: number;
      rerouteSurvival: number;
      archive: { status: string; bucket: string; key: string };
      trace: Array<{ agent: string; tool: string; detail: string }>;
    };
  } | null;
}

export function AwsView({
  status,
  trace,
  engine,
}: {
  status: AwsStatus | null;
  trace: TraceStep[];
  engine: string;
}) {
  const [drawer, setDrawer] = useState<"sam" | "strands">("sam");
  return (
    <section className="aws-view" id="demo-aws-view">
      <div className="aws-hero">
        <div>
          <p className="eyebrow">AWS architecture and execution record</p>
          <h2>Serverless fog operations plane</h2>
          <p>
            {status?.execution?.publicApp ?? "The published app runs the TypeScript engine."}{" "}
            {status?.execution?.liveAws ?? "No live AWS account deployment is claimed."}
          </p>
        </div>
        <div className="engine-badge">
          <span>Active engine</span>
          <strong>{engine === "aws-sam" ? "AWS SAM / API Gateway" : "Local Node engine + AWS contract trace"}</strong>
          <em>Public route stays on the local engine. AWS contract calls are simulated.</em>
        </div>
      </div>

      <div className="arch" aria-label="FogPulse AWS architecture">
        <ArchNode title="Open-Meteo" detail="Visibility · dew point · wind" />
        <ArchNode title="API Gateway" detail="REST /simulate /reroute, API key required" />
        <ArchNode title="Lambda" detail="Telemetry · Cascade · Strands · Snapshot" />
        <ArchNode title="DynamoDB" detail="FogPulseCorridors" />
        <ArchNode title="S3" detail="fogpulse-simulation-snapshots" />
      </div>

      <article>
        <h3>How the data moves</h3>
        <ol className="flow-list">
          <li>Open-Meteo weather enters the telemetry Lambda, which scores radiation fog.</li>
          <li>API Gateway sends an authorized request to the cascade and Strands rerouter Lambdas.</li>
          <li>The Strands agents rank the festive reroute and write hub snapshots to DynamoDB FogPulseCorridors.</li>
          <li>The snapshot Lambda archives the run to S3 fogpulse-simulation-snapshots.</li>
          <li>The public website does not call this path. It runs the same cascade locally so anonymous visitors cannot spend AWS resources.</li>
        </ol>
      </article>

      <article>
        <h3>LocalStack execution record</h3>
        <p className="source">{status?.execution?.localstack ?? "Loading the LocalStack record…"}</p>
        {status?.localstack ? (
          <>
            <p>
              Recorded on {status.localstack.environment}. Strands engine {status.localstack.simulate.engine}.
              Original survival {(status.localstack.simulate.originalSurvival * 100).toFixed(1)}%.
              Reroute survival {(status.localstack.simulate.rerouteSurvival * 100).toFixed(1)}%.
            </p>
            <p>
              S3 {status.localstack.simulate.archive.status}: {status.localstack.simulate.archive.key}
            </p>
            <ul className="ledger">
              {status.localstack.simulate.trace
                .filter((step) => ["fetch_hub_telemetry", "dynamodb_put_corridor", "s3_archive_snapshot", "rank_multimodal_reroutes"].includes(step.tool))
                .map((step) => (
                  <li key={step.tool}>
                    <span className="pill">LocalStack</span>
                    <strong>{step.agent}</strong>
                    <code>{step.tool}</code>
                    <span>{step.detail}</span>
                  </li>
                ))}
            </ul>
          </>
        ) : null}
      </article>

      <div className="aws-grid">
        <article>
          <h3>Service roster</h3>
          <ul className="roster">
            {(status?.stack ?? []).map((item) => (
              <li key={item.service}>
                <strong>{item.service}</strong>
                <span>{item.role}</span>
              </li>
            ))}
          </ul>
        </article>
        <article>
          <h3>Simulated service calls from this public run</h3>
          <ul className="ledger">
            {(status?.ledger ?? []).slice(0, 12).map((entry) => (
              <li key={entry.id}>
                <span className="pill">{entry.mode === "live" ? "live" : "simulated"}</span>
                <strong>{entry.service}</strong>
                <code>{entry.action}</code>
                <span>{entry.resource}</span>
              </li>
            ))}
          </ul>
        </article>
      </div>

      <article>
        <h3>Simulated Strands tool calls from this public run</h3>
        <ul className="ledger">
          {trace.filter((step) => step.aws).map((step) => (
            <li key={step.id}>
              <span className="pill">simulated</span>
              <strong>{step.agent}</strong>
              <code>{step.tool}</code>
              <span>{step.aws?.service} {step.aws?.action}</span>
            </li>
          ))}
        </ul>
      </article>

      <article>
        <div className="button-row">
          <button type="button" className={drawer === "sam" ? "active" : ""} onClick={() => setDrawer("sam")}>SAM template.yaml</button>
          <button type="button" className={drawer === "strands" ? "active" : ""} onClick={() => setDrawer("strands")}>Strands orchestrator</button>
        </div>
        <h3>{drawer === "sam" ? "SAM template inspector" : "AWS Strands Agents orchestrator"}</h3>
        <pre className="template">
          {drawer === "sam"
            ? (status?.template ?? "Loading infrastructure/template.yaml…")
            : (status?.strands ?? "Loading backend/agents/strands_orchestrator.py…")}
        </pre>
      </article>
    </section>
  );
}

function ArchNode({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="arch-node">
      <strong>{title}</strong>
      <span>{detail}</span>
    </div>
  );
}
