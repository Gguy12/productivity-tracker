import {
  efficiencyTrend,
  EFFICIENCY_MIN_SEC,
  type CardioSession,
} from "../../../core/heart";
import { LineChart } from "../../components/LineChart";

export function EfficiencyCard({ sessions }: { sessions: CardioSession[] }) {
  const points = efficiencyTrend(sessions);
  if (points.length === 0) {
    return (
      <p className="text-sm text-muted">
        No steady runs over {EFFICIENCY_MIN_SEC / 60} minutes in this timeframe.
      </p>
    );
  }
  const first = points[0];
  const last = points.at(-1);
  const changePct =
    first && last && points.length > 1
      ? Math.round((last.trend / first.trend - 1) * 1000) / 10
      : null;
  return (
    <div className="flex flex-col gap-3">
      <div>
        <dl>
          <dt className="text-xs text-muted uppercase">4-week average</dt>
          <dd className="font-mono text-display font-bold text-cardio tabular-nums">
            {last?.trend.toFixed(2)}
          </dd>
        </dl>
        {changePct !== null && (
          <p className="font-mono text-xs text-muted tabular-nums">
            {changePct >= 0 ? "+" : ""}
            {changePct}% in this timeframe
          </p>
        )}
      </div>
      <LineChart
        title="Metres per minute per heartbeat on steady Zone 2 runs over 25 minutes. Higher is fitter."
        xLabels={points.map((p) => p.date)}
        series={[
          {
            name: "Run",
            values: points.map((p) => p.efficiencyFactor),
            strokeClass: "stroke-cardio",
            dotsOnly: true,
          },
          {
            name: "4-week average",
            values: points.map((p) => p.trend),
            strokeClass: "stroke-text",
          },
        ]}
        formatY={(v) => v.toFixed(2)}
      />
    </div>
  );
}
