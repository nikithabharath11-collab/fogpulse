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
          <p className="eyebrow">AWS architecture & live telemetry</p>
          <h2>Serverless fog operations plane</h2>
          <p>
            The demo engine runs the same cascade locally. When <code>AWS_API_URL</code> points at API Gateway,
            these calls execute on Lambda, DynamoDB, and S3 in <code>{status?.region ?? "ap-south-1"}</code>
            {status?.endpoint ? ` via ${status.endpoint}` : ""}.
          </p>
        </div>
        <div className="engine-badge">
          <span>Active engine</span>
          <strong>{engine === "aws-sam" ? "AWS SAM / API Gateway" : "Local Node engine + AWS contract trace"}</strong>
          <em>{status?.awsApiConfigured ? "AWS_API_URL is configured" : "AWS_API_URL is unset — contract calls are simulated"}</em>
        </div>
      </div>

      <div className="arch" aria-label="FogPulse AWS architecture">
        <ArchNode title="Open-Meteo" detail="Visibility · dew point · wind" />
        <ArchNode title="API Gateway" detail="REST /simulate /reroute" />
        <ArchNode title="Lambda" detail="Telemetry · Cascade · Strands · Snapshot" />
        <ArchNode title="DynamoDB" detail="FogPulseCorridors" />
        <ArchNode title="S3" detail="fogpulse-simulation-snapshots" />
      </div>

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
          <h3>Live / simulated service calls</h3>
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
        <h3>Strands tool calls from the last run</h3>
        <ul className="ledger">
          {trace.filter((step) => step.aws).map((step) => (
            <li key={step.id}>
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
