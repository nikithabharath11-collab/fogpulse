import type { HistogramBin } from "@/lib/types";

export function DelayChart({ bins, survival }: { bins: HistogramBin[]; survival: number }) {
  const max = Math.max(1, ...bins.map((bin) => bin.count));
  return (
    <div className="chart" role="img" aria-label="Delay distribution histogram">
      <div className="chart-bars">
        {bins.map((bin) => (
          <div className="chart-col" key={bin.startMin}>
            <div
              className="chart-bar"
              style={{ height: `${Math.max(4, (bin.count / max) * 100)}%` }}
              title={`${bin.startMin}–${bin.endMin} min: ${bin.count}`}
            />
            <span>{bin.startMin >= 720 ? "12h+" : `${Math.round(bin.startMin / 60)}h`}</span>
          </div>
        ))}
      </div>
      <p className="chart-caption">
        Arrival delay versus the planned festive arrival. Missed connections are counted in the 12h+ bin. Connection survival {(survival * 100).toFixed(1)}%.
      </p>
    </div>
  );
}
