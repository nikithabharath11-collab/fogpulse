"use client";

import type { TimelineFrame } from "@/lib/types";

export function FogTimeline({
  hour,
  playing,
  frames,
  safestLabel,
  onHour,
  onCommit,
  onTogglePlay,
}: {
  hour: number;
  playing: boolean;
  frames: TimelineFrame[];
  safestLabel: string;
  onHour: (hour: number) => void;
  onCommit: (hour: number) => void;
  onTogglePlay: () => void;
}) {
  const frame = frames.find((item) => item.hour === hour);
  return (
    <div className="timeline">
      <div className="timeline-head">
        <strong>{String(hour).padStart(2, "0")}:00 IST</strong>
        <button type="button" onClick={onTogglePlay}>{playing ? "Pause" : "Play"}</button>
        <span>Safest departure window {safestLabel}</span>
      </div>
      <input
        type="range"
        min={0}
        max={23}
        value={hour}
        aria-label="Christmas Eve hour in IST"
        onChange={(event) => onHour(Number(event.target.value))}
        onPointerUp={(event) => onCommit(Number((event.target as HTMLInputElement).value))}
        onKeyUp={(event) => onCommit(Number((event.target as HTMLInputElement).value))}
      />
      <div className="timeline-scale">
        <span>00:00</span>
        <span>Peak fog 04:00–08:30</span>
        <span>Burn-off after 10:30</span>
        <span>23:00</span>
      </div>
      {frame ? (
        <p className="source">
          Fog-belt mean index {frame.fogBeltMean}. Dense hubs {frame.denseHubs}/12. Network P90 {frame.networkDelay.p90} min.
        </p>
      ) : null}
    </div>
  );
}
