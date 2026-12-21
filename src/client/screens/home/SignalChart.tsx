import type { Signal } from "../../../core/signals";
import { LineChart } from "../../components/LineChart";
import { formatShortDay } from "../../format";

const VERDICT_STROKE: Record<Signal["verdict"], string> = {
  slipping: "stroke-bad",
  exceptional: "stroke-good",
  steady: "stroke-text",
  "not-enough-data": "stroke-muted",
};

// Whole numbers from 10 up keep the axis labels short enough for the chart's margin.
const formatValue = (signal: Signal) => (value: number) =>
  `${Math.abs(value) >= 10 ? Math.round(value).toLocaleString("en-US") : Math.round(value * 10) / 10} ${signal.unit}`;

/** One trend: its weekly values with the owner's usual range behind them, and the sentence that explains the verdict. */
export function SignalChart({ signal }: { signal: Signal }) {
  const { baseline } = signal;
  const band = baseline === null ? undefined : { name: "Your usual range", low: signal.weeks.map(() => baseline.low), high: signal.weeks.map(() => baseline.high) };
  return (
    <section aria-label={signal.label} className="flex flex-col gap-2">
      <h3 className="font-semibold">{signal.label}</h3>
      <p className="text-sm text-muted">{signal.why}</p>
      <LineChart
        title={`${signal.label} per week, last 12 weeks`}
        xLabels={signal.weeks.map((w) => formatShortDay(w.weekStart))}
        series={[{ name: signal.label, values: signal.weeks.map((w) => w.value), strokeClass: VERDICT_STROKE[signal.verdict] }]}
        formatY={formatValue(signal)}
        {...(band === undefined ? {} : { band })}
      />
    </section>
  );
}
