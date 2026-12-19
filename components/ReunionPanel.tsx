"use client";

import { HUB_BY_ID } from "@/lib/hubs";
import { reunionServiceLabel } from "@/lib/reunion";
import type { ReunionSummary } from "@/lib/types";

export function ReunionPanel({ reunion, hourIst }: { reunion: ReunionSummary; hourIst: number }) {
  return (
    <section className="trip-layout">
      <article className="panel">
        <h2>Family Reunion Sync</h2>
        <p>
          Bengaluru, Mumbai, Kolkata, and Lucknow converge on {HUB_BY_ID[reunion.destination].name} for {reunion.targetLabel}.
          Joint arrival probability is the chance every traveler is in Delhi on time in the same Monte Carlo trial.
          Scored at {String(hourIst).padStart(2, "0")}:00 IST on the radiation-fog curve.
        </p>
        <div className="survival bad">
          <span>Joint arrival probability</span>
          <strong>{(reunion.jointArrivalProbability * 100).toFixed(1)}%</strong>
          <em>Bottleneck: {reunion.travelers.find((item) => item.id === reunion.bottleneckTravelerId)?.name}</em>
        </div>
        <ul className="reunion-list">
          {reunion.travelers.map((traveler) => (
            <li key={traveler.id} className={traveler.id === reunion.bottleneckTravelerId ? "bottleneck" : ""}>
              <strong>{traveler.name}</strong>
              <span>{(traveler.onTimeProbability * 100).toFixed(1)}% on time</span>
              <em>{traveler.serviceIds.map(reunionServiceLabel).join(" · ")}</em>
            </li>
          ))}
        </ul>
      </article>
      <article className="panel">
        <h2>Coordinated Strands plan</h2>
        <div className="survival good">
          <span>Coordinated joint arrival</span>
          <strong>{(reunion.coordinatedJointProbability * 100).toFixed(1)}%</strong>
          <em>{(reunion.jointLift * 100).toFixed(1)} point lift</em>
        </div>
        <p>{reunion.rationale}</p>
        <ul className="reunion-list">
          {reunion.coordinated.map((traveler) => (
            <li key={traveler.id}>
              <strong>{traveler.name}</strong>
              <span>{(traveler.onTimeProbability * 100).toFixed(1)}% on time</span>
              <em>{traveler.serviceIds.map(reunionServiceLabel).join(" · ")}</em>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
}
