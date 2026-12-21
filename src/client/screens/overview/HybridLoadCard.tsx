import type { HybridLoad } from "../../../core/overview";
import { LineChart } from "../../components/LineChart";

const shortDate = (date: string) => date.slice(5);

/** Two bar rows on their own scales (sets and minutes can't share an axis), with the HRV band below on the same days. */
export function HybridLoadCard({ load }: { load: HybridLoad }) {
  const maxSets = Math.max(1, ...load.days.map((d) => d.hardSets));
  const maxMin = Math.max(1, ...load.days.map((d) => d.cardioMin));
  const interference = load.days.filter((d) => d.runAfterHeavyLegs);
  const hasHrv = load.hrv.some((p) => p.hrv7dMs !== null);
  return (
    <div className="flex flex-col gap-4">
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
        aria-label="Legend"
      >
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-sm bg-strength"
          />
          Hard sets (RPE 7+)
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-sm bg-cardio" />
          Cardio minutes
        </li>
        <li className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-warning"
          />
          Run the day after heavy legs
        </li>
      </ul>
      <ol className="grid grid-cols-14 gap-1" aria-label="Last 14 days">
        {load.days.map((day) => (
          <li
            key={day.date}
            tabIndex={0}
            title={`${day.date}: ${day.hardSets} hard sets, ${day.cardioMin} cardio min${day.runAfterHeavyLegs ? ", run after heavy legs" : ""}`}
            className="group relative flex flex-col items-center gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-text"
          >
            <span className="sr-only">
              {day.date}: {day.hardSets} hard sets, {day.cardioMin} cardio
              minutes
              {day.runAfterHeavyLegs ? ", run the day after heavy legs" : ""}
            </span>
            <span
              aria-hidden="true"
              className="flex h-12 w-full items-end justify-center"
            >
              <span
                className="w-full max-w-3 rounded-t-sm bg-strength"
                style={{ height: `${(day.hardSets / maxSets) * 100}%` }}
              />
            </span>
            <span
              aria-hidden="true"
              className="flex h-12 w-full items-end justify-center"
            >
              <span
                className="w-full max-w-3 rounded-t-sm bg-cardio"
                style={{ height: `${(day.cardioMin / maxMin) * 100}%` }}
              />
            </span>
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${day.runAfterHeavyLegs ? "bg-warning" : ""}`}
            />
          </li>
        ))}
      </ol>
      <div
        className="flex justify-between font-mono text-xs text-muted tabular-nums"
        aria-hidden="true"
      >
        <span>{shortDate(load.days[0]?.date ?? "")}</span>
        <span>
          max {maxSets} sets · {maxMin} min
        </span>
        <span>{shortDate(load.days.at(-1)?.date ?? "")}</span>
      </div>
      {interference.length > 0 && (
        <p className="text-sm">
          <span className="font-mono tabular-nums">{interference.length}</span>{" "}
          run{interference.length === 1 ? "" : "s"} the day after heavy legs.
          Running on tired legs can cut into strength gains.
        </p>
      )}
      {hasHrv ? (
        <LineChart
          title="HRV 7-day average in your normal range"
          xLabels={load.hrv.map((p) => p.date)}
          series={[
            {
              name: "HRV 7-day",
              values: load.hrv.map((p) => p.hrv7dMs),
              strokeClass: "stroke-cardio",
            },
          ]}
          band={{
            name: "Normal range",
            low: load.hrv.map((p) => p.bandLowMs),
            high: load.hrv.map((p) => p.bandHighMs),
          }}
          formatY={(v) => `${v.toFixed(0)} ms`}
        />
      ) : (
        <p className="text-sm text-muted">HRV is missing for these 14 days.</p>
      )}
    </div>
  );
}
