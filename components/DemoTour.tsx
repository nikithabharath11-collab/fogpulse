"use client";

import { DEMO_STEPS } from "@/lib/demoTour";

export function DemoTour({
  stepIndex,
  onBack,
  onNext,
  onExit,
}: {
  stepIndex: number;
  onBack: () => void;
  onNext: () => void;
  onExit: () => void;
}) {
  const step = DEMO_STEPS[stepIndex];
  if (!step) return null;
  const last = stepIndex === DEMO_STEPS.length - 1;

  return (
    <aside className="demo-tour" aria-live="polite">
      <p className="eyebrow">Guided demo · step {stepIndex + 1} of {DEMO_STEPS.length}</p>
      <h2>{step.title}</h2>
      <p>{step.body}</p>
      <div className="button-row">
        <button type="button" onClick={onBack} disabled={stepIndex === 0}>Back</button>
        <button type="button" onClick={last ? onExit : onNext}>{last ? "Finish" : "Next"}</button>
        <button type="button" onClick={onExit}>Exit</button>
      </div>
    </aside>
  );
}
