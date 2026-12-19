import type { TraceStep } from "@/lib/types";

export function AgentTrace({ steps }: { steps: TraceStep[] }) {
  return (
    <ol className="trace">
      {steps.map((step) => (
        <li key={step.id}>
          <div className="trace-top">
            <strong>{step.agent}</strong>
            <code>{step.tool}</code>
            <span className={`pill ${step.status}`}>{step.status}</span>
            <span className="muted">{step.durationMs} ms</span>
          </div>
          <p>{step.detail}</p>
          {step.aws ? (
            <p className="aws-chip">
              {step.aws.service} · {step.aws.action} · {step.aws.resource}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
