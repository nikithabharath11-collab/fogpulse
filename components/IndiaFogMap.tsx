"use client";

import { HUBS, INDIA_OUTLINE, project } from "@/lib/hubs";
import type { CorridorSimulation, FogAssessment, HubId } from "@/lib/types";

const WIDTH = 640;
const HEIGHT = 740;

export function IndiaFogMap({
  fog,
  corridors,
  selected,
  onSelect,
}: {
  fog: FogAssessment[];
  corridors: CorridorSimulation[];
  selected: HubId | null;
  onSelect: (hub: HubId) => void;
}) {
  const fogByHub = Object.fromEntries(fog.map((item) => [item.hubId, item]));
  const outline = INDIA_OUTLINE.map(([lon, lat], index) => {
    const point = project(lon, lat, WIDTH, HEIGHT);
    return `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
  }).join(" ");

  const drawn = new Set<string>();

  return (
    <svg className="india-map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="India winter fog corridor map">
      <defs>
        <radialGradient id="sea" cx="50%" cy="40%" r="70%">
          <stop offset="0%" stopColor="#122033" />
          <stop offset="100%" stopColor="#070b12" />
        </radialGradient>
        <filter id="fogblur">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <rect width={WIDTH} height={HEIGHT} fill="url(#sea)" />
      <path d={`${outline} Z`} fill="#132033" stroke="#8fb4c9" strokeWidth="1.4" />
      {corridors.map((corridor) => {
        const key = [corridor.from, corridor.to].sort().join("-") + corridor.mode;
        if (drawn.has(key)) return null;
        drawn.add(key);
        const from = HUBS.find((hub) => hub.id === corridor.from)!;
        const to = HUBS.find((hub) => hub.id === corridor.to)!;
        const a = project(from.lon, from.lat, WIDTH, HEIGHT);
        const b = project(to.lon, to.lat, WIDTH, HEIGHT);
        const heat = Math.min(1, corridor.delay.p50 / 180);
        const color = corridor.mode === "flight" ? mix("#7dd3fc", "#fb7185", heat) : mix("#f5d08a", "#fb7185", heat);
        return (
          <line
            key={corridor.corridorId}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={color}
            strokeWidth={corridor.mode === "flight" ? 1.4 : 2.1}
            strokeDasharray={corridor.mode === "flight" ? "5 6" : undefined}
            opacity={0.85}
          />
        );
      })}
      {HUBS.map((hub) => {
        const assessment = fogByHub[hub.id];
        const point = project(hub.lon, hub.lat, WIDTH, HEIGHT);
        const severity = assessment?.index ?? 0;
        const radius = 10 + severity / 8;
        return (
          <g key={hub.id} className="hub-node" onClick={() => onSelect(hub.id)} style={{ cursor: "pointer" }}>
            {severity >= 40 ? (
              <circle
                cx={point.x}
                cy={point.y}
                r={radius + 16}
                fill={fogColor(severity)}
                opacity={0.18 + severity / 280}
                filter="url(#fogblur)"
                className="fog-pulse"
              />
            ) : null}
            <circle
              cx={point.x}
              cy={point.y}
              r={selected === hub.id ? 8 : 6}
              fill={fogColor(severity)}
              stroke={selected === hub.id ? "#fff7e6" : "#0b1220"}
              strokeWidth="2"
            />
            <text x={point.x + labelOffset(hub.id).dx} y={point.y + labelOffset(hub.id).dy} className="hub-label" textAnchor={labelOffset(hub.id).anchor}>
              {hub.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function labelOffset(id: HubId): { dx: number; dy: number; anchor: "start" | "end" } {
  switch (id) {
    case "DEL":
      return { dx: -10, dy: -12, anchor: "end" };
    case "CNB":
      return { dx: -10, dy: 16, anchor: "end" };
    case "AGR":
      return { dx: -10, dy: 4, anchor: "end" };
    case "JAI":
      return { dx: -10, dy: 14, anchor: "end" };
    case "LKO":
      return { dx: 10, dy: -10, anchor: "start" };
    case "VNS":
      return { dx: 10, dy: 14, anchor: "start" };
    case "IXC":
      return { dx: 10, dy: -8, anchor: "start" };
    case "ATQ":
      return { dx: -10, dy: -8, anchor: "end" };
    default:
      return { dx: 10, dy: -8, anchor: "start" };
  }
}

function fogColor(severity: number): string {
  if (severity >= 85) return "#f8fafc";
  if (severity >= 68) return "#dbeafe";
  if (severity >= 48) return "#93c5fd";
  if (severity >= 28) return "#f5d08a";
  return "#34d399";
}

function mix(a: string, b: string, t: number): string {
  const pa = hex(a);
  const pb = hex(b);
  const m = pa.map((value, index) => Math.round(value + (pb[index] - value) * t));
  return `rgb(${m[0]}, ${m[1]}, ${m[2]})`;
}

function hex(value: string): number[] {
  return [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));
}
