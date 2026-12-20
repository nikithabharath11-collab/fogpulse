"use client";

import { useEffect, useMemo, useState } from "react";
import { AgentTrace } from "@/components/AgentTrace";
import { AwsView } from "@/components/AwsView";
import { DecisionDesk } from "@/components/DecisionDesk";
import { DemoTour } from "@/components/DemoTour";
import { DelayChart } from "@/components/DelayChart";
import { FogTimeline } from "@/components/FogTimeline";
import { IndiaFogMap } from "@/components/IndiaFogMap";
import { ReunionPanel } from "@/components/ReunionPanel";
import { HUBS, HUB_BY_ID } from "@/lib/hubs";
import { DEMO_STEPS } from "@/lib/demoTour";
import { FESTIVE_TRIPS } from "@/lib/trips";
import type { HubId, SimulationResponse, WeatherMode } from "@/lib/types";

type Tab = "corridor" | "trip" | "desk" | "reunion" | "aws";

export function FogPulseApp() {
  const [tab, setTab] = useState<Tab>("corridor");
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("severe");
  const [tripId, setTripId] = useState("del-cnb-blr");
  const [selected, setSelected] = useState<HubId | null>("DEL");
  const [overrides, setOverrides] = useState<Partial<Record<HubId, number>>>({});
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [awsStatus, setAwsStatus] = useState<Parameters<typeof AwsView>[0]["status"]>(null);
  const [hour, setHour] = useState(6);
  const [playing, setPlaying] = useState(false);
  const [demoStep, setDemoStep] = useState<number | null>(null);

  const trip = FESTIVE_TRIPS.find((item) => item.id === tripId) ?? FESTIVE_TRIPS[0];

  async function run(nextMode = weatherMode, nextOverrides = overrides, nextTrip = tripId, nextHour = hour) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          weatherMode: nextMode,
          trials: 800,
          seed: 24122026,
          severityOverrides: nextOverrides,
          tripId: nextTrip,
          hourIst: nextHour,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Simulation failed");
      setResult(data as SimulationResponse);
      const status = await fetch("/api/aws/status").then((res) => res.json());
      setAwsStatus(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void run("severe", {}, "del-cnb-blr");
    // Initial festive cold-wave rehearsal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setHour((current) => (current + 1) % 24);
    }, 700);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (demoStep === null) return;
    const step = DEMO_STEPS[demoStep];
    setTab(step.tab);
    const timer = window.setTimeout(() => {
      document.getElementById(step.target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 40);
    return () => window.clearTimeout(timer);
  }, [demoStep]);

  const frame = result?.timeline.find((item) => item.hour === hour);
  const demoTarget = demoStep === null ? null : DEMO_STEPS[demoStep]?.target;
  const viewFog = frame?.fog ?? result?.fog ?? [];
  const viewWeather = frame?.weather ?? result?.weather ?? [];
  const viewCorridors = frame?.corridors ?? result?.corridors ?? [];
  const viewBottlenecks = frame?.bottlenecks ?? result?.bottlenecks ?? [];
  const viewDelay = frame?.networkDelay ?? result?.networkDelay;
  const selectedFog = viewFog.find((item) => item.hubId === selected);
  const selectedWeather = viewWeather.find((item) => item.hubId === selected);
  const denseCount = viewFog.filter((item) => item.index >= 68).length;

  const survival = result?.trip?.connectionSurvival ?? 0;
  const rerouteSurvival = result?.reroute?.simulation.connectionSurvival ?? 0;

  const hubRows = useMemo(() => viewFog, [viewFog]);

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Winter Hacks · Bharat Builds on AWS</p>
          <h1>FogPulse</h1>
          <p className="lede">
            Radiation fog over the Indo-Gangetic plain, turned into a delay cascade and a festive reroute.
          </p>
        </div>
        <div className="nav-row">
          <nav className="tabs" aria-label="FogPulse views">
            <button className={tab === "corridor" ? "active" : ""} onClick={() => setTab("corridor")}>Fog corridor</button>
            <button className={tab === "trip" ? "active" : ""} onClick={() => setTab("trip")}>Festive reroute</button>
            <button className={tab === "desk" ? "active" : ""} onClick={() => setTab("desk")}>Decision desk</button>
            <button className={tab === "reunion" ? "active" : ""} onClick={() => setTab("reunion")}>Family reunion</button>
            <button className={tab === "aws" ? "active" : ""} onClick={() => setTab("aws")}>AWS telemetry</button>
          </nav>
          <div className="export-actions">
            <button type="button" className="demo-start" onClick={() => setDemoStep(0)}>Start guided demo</button>
            <a className="button-link" href="/api/brief?format=markdown" title="Export Travel Survival Brief">Export brief</a>
            <a className="button-link" href="/api/brief?format=json" title="JSON snapshot">JSON</a>
          </div>
        </div>
      </header>

      {demoStep !== null ? (
        <DemoTour
          stepIndex={demoStep}
          onBack={() => setDemoStep((step) => Math.max(0, (step ?? 1) - 1))}
          onNext={() => setDemoStep((step) => Math.min(DEMO_STEPS.length - 1, (step ?? 0) + 1))}
          onExit={() => setDemoStep(null)}
        />
      ) : null}

      <section className="metrics">
        <Metric label="Dense-fog hubs" value={`${denseCount} / 12`} />
        <Metric label="Network P90 delay" value={viewDelay ? `${viewDelay.p90} min` : "—"} />
        <Metric label="Trip survival" value={result?.trip ? `${(survival * 100).toFixed(1)}%` : "—"} />
        <Metric label="Reroute survival" value={result?.reroute ? `${(rerouteSurvival * 100).toFixed(1)}%` : "—"} />
        <Metric label="Bottleneck" value={viewBottlenecks[0]?.name ?? "—"} />
      </section>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="loading">Running the Monte Carlo cascade…</p> : null}

      {tab === "corridor" ? (
        <section className="layout">
          <aside className="panel">
            <h2>Fog-front controls</h2>
            <div className="button-row">
              <button onClick={() => { setWeatherMode("live"); setOverrides({}); void run("live", {}, tripId); }}>Pull live weather</button>
              <button onClick={() => { setWeatherMode("fallback"); setOverrides({}); void run("fallback", {}, tripId); }}>Dec 20 fallback</button>
              <button className="danger" onClick={() => { setWeatherMode("severe"); setOverrides({}); void run("severe", {}, tripId); }}>
                Severe cold wave
              </button>
            </div>
            <p className="source">{result?.weatherSource ?? "Waiting for telemetry"}</p>
            <div className="sliders">
              {HUBS.map((hub) => {
                const current = overrides[hub.id] ?? hubRows.find((item) => item.hubId === hub.id)?.index ?? 0;
                return (
                  <label key={hub.id}>
                    <span>{hub.name}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={current}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        const next = { ...overrides, [hub.id]: value };
                        setOverrides(next);
                      }}
                      onMouseUp={(event) => {
                        const value = Number((event.target as HTMLInputElement).value);
                        void run(weatherMode, { ...overrides, [hub.id]: value }, tripId);
                      }}
                      onTouchEnd={(event) => {
                        const value = Number((event.target as HTMLInputElement).value);
                        void run(weatherMode, { ...overrides, [hub.id]: value }, tripId);
                      }}
                    />
                    <em>{current}</em>
                  </label>
                );
              })}
            </div>
          </aside>

          <section className={`panel map-panel ${demoTarget === "demo-map" ? "demo-focus" : ""}`} id="demo-map">
            <div className="panel-head">
              <h2>India winter fog corridor</h2>
              <p>Solid lines are rail. Dashed lines are flights. Colour tracks P50 cascade delay.</p>
            </div>
            {result ? (
              <FogTimeline
                hour={hour}
                playing={playing}
                frames={result.timeline}
                safestLabel={result.safestDepartureWindow.label}
                onHour={(next) => {
                  setPlaying(false);
                  setHour(next);
                }}
                onCommit={(next) => {
                  setHour(next);
                  void run(weatherMode, overrides, tripId, next);
                }}
                onTogglePlay={() => {
                  setPlaying((value) => {
                    if (value) void run(weatherMode, overrides, tripId, hour);
                    return !value;
                  });
                }}
              />
            ) : null}
            {result ? (
              <IndiaFogMap fog={viewFog} corridors={viewCorridors} selected={selected} onSelect={setSelected} />
            ) : (
              <div className="map-placeholder" />
            )}
          </section>

          <aside className="panel">
            <h2>{selected ? HUB_BY_ID[selected].name : "Hub"}</h2>
            {selectedFog && selectedWeather ? (
              <dl className="facts">
                <div><dt>Fog index</dt><dd>{selectedFog.index} · {selectedFog.label}</dd></div>
                <div><dt>Visibility</dt><dd>{Math.round(selectedWeather.visibilityM)} m{overrides[selected!] !== undefined ? " · slider override active" : ""}</dd></div>
                <div><dt>Temp / dew point</dt><dd>{selectedWeather.temperatureC}°C / {selectedWeather.dewPointC}°C</dd></div>
                <div><dt>Depression</dt><dd>{selectedFog.dewPointDepressionC}°C</dd></div>
                <div><dt>Humidity / wind</dt><dd>{selectedWeather.humidity}% · {selectedWeather.windKmh} km/h</dd></div>
                <div><dt>Source</dt><dd>{selectedWeather.source}</dd></div>
              </dl>
            ) : null}
            <h3>Bottleneck ranking</h3>
            <ol className="rank">
              {viewBottlenecks.slice(0, 6).map((item) => (
                <li key={item.hubId}>
                  <button onClick={() => setSelected(item.hubId)}>{item.name}</button>
                  <span>{item.score}</span>
                </li>
              ))}
            </ol>
          </aside>
        </section>
      ) : null}

      {tab === "trip" ? (
        <section className="trip-layout">
          <article className="panel">
            <h2>Festive itinerary</h2>
            <label className="select-label">
              Trip
              <select
                value={tripId}
                onChange={(event) => {
                  setTripId(event.target.value);
                  void run(weatherMode, overrides, event.target.value);
                }}
              >
                {FESTIVE_TRIPS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label} · {item.date}</option>
                ))}
              </select>
            </label>
            <p>{trip.summary}</p>
            <ol className="legs">
              {trip.legs.map((leg) => (
                <li key={leg.serviceId}>{leg.serviceId} · {leg.mode} · {HUB_BY_ID[leg.from].name} → {HUB_BY_ID[leg.to].name}</li>
              ))}
            </ol>
            {result?.trip ? (
              <>
                <div className="survival bad">
                  <span>Planned connection survival</span>
                  <strong>{(result.trip.connectionSurvival * 100).toFixed(1)}%</strong>
                  <em>P50 {result.trip.delay.p50} min · P90 {result.trip.delay.p90} min</em>
                </div>
                <DelayChart bins={result.trip.histogram} survival={result.trip.connectionSurvival} />
              </>
            ) : null}
          </article>

          <article className={`panel ${demoTarget === "demo-reroute" ? "demo-focus" : ""}`} id="demo-reroute">
            <h2>Strands reroute</h2>
            {result?.reroute ? (
              <>
                <div className="survival good">
                  <span>{result.reroute.label}</span>
                  <strong>{(result.reroute.simulation.connectionSurvival * 100).toFixed(1)}%</strong>
                  <em>
                    {(result.reroute.survivalLift * 100).toFixed(1)} point lift · P50 {result.reroute.simulation.delay.p50} min
                  </em>
                </div>
                <p>{result.reroute.rationale}</p>
                <ol className="legs">
                  {result.reroute.legs.map((leg) => (
                    <li key={leg.serviceId}>{leg.serviceId} · {leg.mode} · {HUB_BY_ID[leg.from].name} → {HUB_BY_ID[leg.to].name}</li>
                  ))}
                </ol>
                <DelayChart bins={result.reroute.simulation.histogram} survival={result.reroute.simulation.connectionSurvival} />
              </>
            ) : (
              <p>No alternate plan was required.</p>
            )}
          </article>

          <article className="panel span-2">
            <h2>Multi-agent execution trace</h2>
            <p className="source">Fog Physics Analyst → Cascade Graph Simulator → Festive Rerouting Agent</p>
            {result ? <AgentTrace steps={result.trace} /> : null}
          </article>
        </section>
      ) : null}

      {tab === "desk" && result ? (
        <div className={demoTarget === "demo-advisor" ? "demo-focus" : ""}>
          <DecisionDesk key={trip.id} result={result} trip={trip} />
        </div>
      ) : null}

      {tab === "reunion" && result ? <ReunionPanel reunion={result.reunion} hourIst={result.hourIst} /> : null}

      {tab === "aws" ? (
        <div id="demo-aws" className={demoTarget === "demo-aws" ? "demo-focus" : ""}>
          <AwsView status={awsStatus} trace={result?.trace ?? []} engine={result?.engine ?? "node-local"} />
        </div>
      ) : null}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
