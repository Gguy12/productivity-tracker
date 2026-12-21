import {
  DRIFT_LIMIT_PCT,
  DRIFT_MIN_SEC,
  isSteadyRun,
  type CardioSession,
} from "../../../core/heart";
import { LineChart } from "../../components/LineChart";

export function DriftCard({
  sessions,
  liftDates,
}: {
  sessions: CardioSession[];
  liftDates: Set<string>;
}) {
  const runs = sessions.filter(
    (s) => isSteadyRun(s, DRIFT_MIN_SEC) && s.decouplingPct !== null,
  );
  if (runs.length === 0)
    return (
      <p className="text-sm text-muted">
        No steady runs over {DRIFT_MIN_SEC / 60} minutes with lap data in this
        timeframe.
      </p>
    );
  const drift = runs.map((s) => s.decouplingPct ?? 0);
  const over = drift.filter((d) => d > DRIFT_LIMIT_PCT).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <span className="font-mono font-bold tabular-nums">
          {runs.length - over}
        </span>{" "}
        of {runs.length} steady runs stayed under {DRIFT_LIMIT_PCT}% drift.
      </p>
      <LineChart
        title="Heart rate drift: how much less speed per heartbeat in the second half of a run"
        xLabels={runs.map((s) => s.date)}
        series={[
          {
            name: `Under ${DRIFT_LIMIT_PCT}%`,
            values: drift.map((d) => (d <= DRIFT_LIMIT_PCT ? d : null)),
            strokeClass: "stroke-cardio",
            dotsOnly: true,
          },
          {
            name: `Over ${DRIFT_LIMIT_PCT}%`,
            values: drift.map((d) => (d > DRIFT_LIMIT_PCT ? d : null)),
            strokeClass: "stroke-warning",
            dotsOnly: true,
          },
        ]}
        reference={{
          value: DRIFT_LIMIT_PCT,
          label: `${DRIFT_LIMIT_PCT}% line`,
        }}
        formatY={(v) => `${v.toFixed(1)}%`}
        describe={(i) => {
          const run = runs[i];
          return run && liftDates.has(run.date) ? (
            <p className="text-strength">Lifting day</p>
          ) : null;
        }}
      />
    </div>
  );
}
