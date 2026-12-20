"use client";

import { useMemo, useState } from "react";
import { adviseConnection, type DelayUpdateStatus } from "@/lib/connectionAdvisor";
import { buildFamilyUpdate } from "@/lib/familyUpdate";
import { CORRIDORS, getService } from "@/lib/graph";
import { severityMap } from "@/lib/fogPhysics";
import { visibilityMap } from "@/lib/monteCarlo";
import { stressTestPlan } from "@/lib/stressTest";
import type { FestiveTrip, SimulationResponse } from "@/lib/types";

const SERVICES = CORRIDORS.flatMap((corridor) => corridor.services);

export function DecisionDesk({ result, trip }: { result: SimulationResponse; trip: FestiveTrip }) {
  const first = trip.legs[0];
  const second = trip.legs[1] ?? trip.legs[0];
  const [leg1, setLeg1] = useState(first.serviceId);
  const [leg2, setLeg2] = useState(second.serviceId);
  const [delayText, setDelayText] = useState("55");
  const [ageText, setAgeText] = useState("4");
  const [transferText, setTransferText] = useState(String(second.transferMin || 90));
  const [stressSeverity, setStressSeverity] = useState(90);
  const [copied, setCopied] = useState(false);

  const severity = useMemo(() => severityMap(result.fog), [result.fog]);
  const visibility = useMemo(() => visibilityMap(result.weather), [result.weather]);
  const leg1Service = getService(leg1);
  const leg1Options = SERVICES.filter((service) => service.from === trip.origin || service.id === leg1);
  const leg2Options = SERVICES.filter((service) => !leg1Service || service.from === leg1Service.to);

  const advice = useMemo(() => {
    try {
      const observed = delayText.trim() === "" ? null : Number(delayText);
      const age = ageText.trim() === "" ? null : Number(ageText);
      return adviseConnection({
        leg1ServiceId: leg1,
        leg2ServiceId: leg2,
        observedDelayMin: observed !== null && Number.isFinite(observed) ? observed : null,
        delayAgeMin: age !== null && Number.isFinite(age) ? age : null,
        transferMin: Number(transferText) || 90,
        severity,
        visibility,
        trials: 500,
        seed: result.seed,
      });
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Could not score this connection." };
    }
  }, [ageText, delayText, leg1, leg2, result.seed, severity, transferText, visibility]);

  const family = useMemo(() => buildFamilyUpdate(result, trip), [result, trip]);
  const stress = useMemo(
    () => stressTestPlan(trip, result.weather, stressSeverity, 220, result.seed),
    [result.seed, result.weather, stressSeverity, trip],
  );

  async function copyFamilyUpdate() {
    try {
      await navigator.clipboard.writeText(family.combined);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="desk-stack">
      <div className="desk-layout" id="demo-advisor">
      <article className="panel">
        <h2>Connection Decision Advisor</h2>
        <p className="source">
          Fog Mode check for a two-leg festive connection. Enter the current delay and the platform or terminal change time.
        </p>
        <div className="advisor-grid">
          <label className="select-label">
            First leg
            <select value={leg1} onChange={(event) => {
              const next = event.target.value;
              setLeg1(next);
              const arrival = getService(next)?.to;
              const stillValid = SERVICES.find((service) => service.id === leg2 && service.from === arrival);
              if (!stillValid) {
                const replacement = SERVICES.find((service) => service.from === arrival);
                if (replacement) setLeg2(replacement.id);
              }
            }}>
              {leg1Options.map((service) => (
                <option key={service.id} value={service.id}>{service.name} · {service.from}→{service.to}</option>
              ))}
            </select>
          </label>
          <label className="select-label">
            Second leg
            <select value={leg2} onChange={(event) => setLeg2(event.target.value)}>
              {leg2Options.map((service) => (
                <option key={service.id} value={service.id}>{service.name} · {service.from}→{service.to}</option>
              ))}
            </select>
          </label>
          <label className="select-label">
            First-leg delay now (min)
            <input value={delayText} onChange={(event) => setDelayText(event.target.value)} inputMode="numeric" placeholder="Leave blank if the board is missing" />
          </label>
          <label className="select-label">
            Delay update age (min)
            <input value={ageText} onChange={(event) => setAgeText(event.target.value)} inputMode="numeric" placeholder="Leave blank if unknown" />
          </label>
          <label className="select-label">
            Platform or terminal change (min)
            <input value={transferText} onChange={(event) => setTransferText(event.target.value)} inputMode="numeric" />
          </label>
        </div>
      </article>

      <article className="panel desk-result">
        <h2>Decision</h2>
        {"error" in advice ? (
          <p className="error">{advice.error}</p>
        ) : (
          <>
            <div className={`survival ${advice.decision === "keep" ? "good" : "bad"}`}>
              <span>{advice.decisionLabel}</span>
              <strong>{(advice.survivalProbability * 100).toFixed(1)}%</strong>
              <em>
                Survival probability · confidence {(advice.confidence * 100).toFixed(0)}% · {statusLabel(advice.updateStatus)}
              </em>
            </div>
            <p className="source">
              Alert threshold: survival below {(advice.alertThreshold * 100).toFixed(0)}%.
              {advice.alert ? " Alert is on." : " Alert is off."}
              {" "}Transfer varies from {advice.transferLowMin} to {advice.transferHighMin} min.
            </p>
            {advice.nextService ? (
              <p>
                Next available service: {advice.nextService.name} ({advice.nextService.serviceId}),
                scheduled {advice.nextService.scheduledDeparture}, expected departure {advice.nextService.expectedDeparture} IST.
              </p>
            ) : null}
            <ul className="reason-list">
              {advice.reasoning.map((line) => <li key={line}>{line}</li>)}
            </ul>
          </>
        )}
      </article>
      </div>

      {"error" in advice ? null : (
        <article className="panel">
          <h3>How the delay update changes confidence</h3>
          <ul className="reunion-list confidence-row">
            {advice.confidenceCases.map((item) => (
              <li key={item.status}>
                <strong>{statusLabel(item.status)}</strong>
                <span>Survival {(item.survivalProbability * 100).toFixed(1)}%</span>
                <em>Confidence {(item.confidence * 100).toFixed(0)}%</em>
              </li>
            ))}
          </ul>
        </article>
      )}

      <div className="trip-layout">
      <article className="panel">
        <h2>Family update</h2>
        <p className="source">English and Hindi, generated from the current simulation. Copy only. FogPulse does not send this message.</p>
        <pre className="family-note">{family.english}</pre>
        <pre className="family-note" lang="hi">{family.hindi}</pre>
        <button type="button" onClick={() => void copyFamilyUpdate()}>{copied ? "Copied" : "Copy family update"}</button>
      </article>

      <article className="panel span-2">
        <h2>Fog stress test</h2>
        <p className="source">
          Raise fog severity and watch when the recommended plan stops being reliable.
          Ranking uses the same Monte Carlo scores as the AWS Strands tool <code>{stress.strandsTool}</code> in <code>backend/agents/strands_orchestrator.py</code>.
        </p>
        <label className="select-label">
          Fog-belt severity {stressSeverity}
          <input
            type="range"
            min={0}
            max={100}
            value={stressSeverity}
            onChange={(event) => setStressSeverity(Number(event.target.value))}
          />
        </label>
        <div className={`survival ${stress.recommendedSurvival >= stress.reliableThreshold ? "good" : "bad"}`}>
          <span>{stress.recommendedLabel}</span>
          <strong>{(stress.recommendedSurvival * 100).toFixed(1)}%</strong>
          <em>
            Reliable at or above {(stress.reliableThreshold * 100).toFixed(0)}%.
            {stress.plannedBreakpointSeverity === null
              ? " The planned connection stays reliable across this range."
              : ` The planned connection stops being reliable at severity ${stress.plannedBreakpointSeverity}.`}
            {stress.holdsThroughMax
              ? " The clear-weather choice stays reliable through severity 100."
              : ` The clear-weather choice stops being reliable at severity ${stress.breakpointSeverity}.`}
          </em>
        </div>
        <p>{stress.explanation}</p>
        <ul className="reunion-list">
          {stress.alternatives.map((item) => (
            <li key={item.id} className={item.verdict === "chosen" ? "" : "bottleneck"}>
              <strong>{item.verdict === "chosen" ? "Chosen" : "Rejected"} · {item.label}</strong>
              <span>Survival {(item.survival * 100).toFixed(1)}% · P50 delay {item.delayP50} min</span>
              <em>{item.reason}</em>
            </li>
          ))}
        </ul>
        <div className="stress-curve" aria-label="Survival by fog severity">
          {stress.curve.map((point) => (
            <div key={point.severity} className="stress-col">
              <div className="stress-bar planned" style={{ height: `${Math.max(4, point.plannedSurvival * 100)}%` }} title={`Planned ${(point.plannedSurvival * 100).toFixed(0)}%`} />
              <div className="stress-bar recommended" style={{ height: `${Math.max(4, point.recommendedSurvival * 100)}%` }} title={`Recommended ${(point.recommendedSurvival * 100).toFixed(0)}%`} />
              <span>{point.severity}</span>
            </div>
          ))}
        </div>
        <p className="source">Gold bars are the planned connection. Green bars are the plan Strands would choose at that severity.</p>
      </article>
      </div>
    </section>
  );
}

function statusLabel(status: DelayUpdateStatus): string {
  if (status === "fresh") return "Fresh delay update";
  if (status === "stale") return "Stale delay update";
  return "Missing delay update";
}
