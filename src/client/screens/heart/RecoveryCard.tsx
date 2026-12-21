import { daysBelowBand, hrvRecovery } from "../../../core/heart";
import type { DailyRecovery } from "../../../core/readiness";
import { LineChart } from "../../components/LineChart";

const DAYS_SHOWN = 30;

export function RecoveryCard({
  recovery,
  today,
}: {
  recovery: DailyRecovery[];
  today: string;
}) {
  const points = hrvRecovery(recovery, today, DAYS_SHOWN);
  const streaks = daysBelowBand(points);
  const hasHrv = points.some((p) => p.hrv7dMs !== null);
  const hasRestingHr = points.some((p) => p.restingHrBpm !== null);
  if (!hasHrv && !hasRestingHr)
    return (
      <p className="text-sm text-muted">
        No HRV or resting heart rate in the last 30 days.
      </p>
    );
  const dates = points.map((p) => p.date);
  return (
    <div className="flex flex-col gap-4">
      {streaks.map((streak) => (
        <p
          key={streak[0]}
          role="alert"
          className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
        >
          HRV sat under your normal range for {streak.length} days in a row (
          <span className="font-mono whitespace-nowrap tabular-nums">
            {streak[0]}
          </span>{" "}
          to{" "}
          <span className="font-mono whitespace-nowrap tabular-nums">
            {streak.at(-1)}
          </span>
          ). Consider an easier day.
        </p>
      ))}
      {hasHrv ? (
        <LineChart
          title="HRV, 7-day average, in a band ±7% around your 30-day baseline"
          xLabels={dates}
          series={[
            {
              name: "HRV 7-day",
              values: points.map((p) => p.hrv7dMs),
              strokeClass: "stroke-cardio",
            },
            {
              name: "Nightly HRV",
              values: points.map((p) => p.hrvMs),
              strokeClass: "stroke-muted",
              dotsOnly: true,
            },
          ]}
          band={{
            name: "Normal range",
            low: points.map((p) => p.bandLowMs),
            high: points.map((p) => p.bandHighMs),
          }}
          formatY={(v) => `${v.toFixed(0)} ms`}
        />
      ) : (
        <p className="text-sm text-muted">
          HRV is missing for the last 30 days.
        </p>
      )}
      {hasRestingHr ? (
        <LineChart
          title="Resting heart rate and its 30-day baseline. Lower is usually better recovered."
          xLabels={dates}
          series={[
            {
              name: "Resting HR",
              values: points.map((p) => p.restingHrBpm),
              strokeClass: "stroke-cardio",
            },
            {
              name: "Baseline",
              values: points.map((p) => p.restingHrBaselineBpm),
              strokeClass: "stroke-muted",
              dashed: true,
            },
          ]}
          formatY={(v) => `${v.toFixed(0)} bpm`}
        />
      ) : (
        <p className="text-sm text-muted">
          Resting heart rate is missing for the last 30 days.
        </p>
      )}
    </div>
  );
}
