import { useState } from "react";
import {
  e1rmHistory,
  perBodyweight,
  type BodyweightEntry,
  type LiftSet,
} from "../../../core/lifts";
import { Chip } from "../../components/fields";
import { LineChart } from "../../components/LineChart";

type Mode = "absolute" | "relative";

export function AnchorLiftCard({
  sets,
  anchors,
  bodyweights,
}: {
  sets: LiftSet[];
  anchors: string[];
  bodyweights: BodyweightEntry[];
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("absolute");
  const exercise =
    chosen !== null && anchors.includes(chosen) ? chosen : anchors[0];
  if (exercise === undefined)
    return (
      <p className="text-sm text-muted">
        No working sets with weight and reps in this timeframe.
      </p>
    );

  const points = perBodyweight(e1rmHistory(sets, exercise), bodyweights);
  const values = points.map((p) => (mode === "absolute" ? p.e1rmKg : p.value));
  const latest = points.at(-1);
  const first = points[0];
  const changePct =
    latest && first && points.length > 1
      ? Math.round((latest.e1rmKg / first.e1rmKg - 1) * 1000) / 10
      : null;
  const unit = mode === "absolute" ? " kg" : " × BW";
  const format = (v: number) =>
    mode === "absolute" ? `${Math.round(v)} kg` : `${v.toFixed(2)} × BW`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Exercise">
        {anchors.map((name) => (
          <Chip
            key={name}
            label={name}
            pressed={name === exercise}
            onToggle={() => {
              setChosen(name);
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        {latest && (
          <p className="flex flex-col">
            <span className="text-xs tracking-wide text-muted uppercase">
              Latest estimated 1RM
            </span>
            <span className="font-mono text-display font-bold text-strength tabular-nums">
              {mode === "absolute"
                ? Math.round(latest.e1rmKg)
                : latest.value === null
                  ? "Missing"
                  : latest.value.toFixed(2)}
              <span className="text-base text-muted">
                {mode === "absolute" || latest.value !== null ? unit : ""}
              </span>
            </span>
            {changePct !== null && (
              <span className="font-mono text-xs text-muted tabular-nums">
                {changePct >= 0 ? "+" : "−"}
                {Math.abs(changePct)}% in this timeframe
              </span>
            )}
          </p>
        )}
        <div className="flex gap-2" role="group" aria-label="Scale">
          <Chip
            label="Absolute (kg)"
            pressed={mode === "absolute"}
            onToggle={() => {
              setMode("absolute");
            }}
          />
          <Chip
            label="Per kg body weight"
            pressed={mode === "relative"}
            onToggle={() => {
              setMode("relative");
            }}
          />
        </div>
      </div>
      <LineChart
        title={`${exercise}: estimated 1RM (Epley) per training day${mode === "relative" ? ", divided by 7-day median body weight" : ""}. Rings mark records.`}
        xLabels={points.map((p) => p.date)}
        series={[{ name: exercise, values, strokeClass: "stroke-strength" }]}
        formatY={format}
        markers={new Set(points.flatMap((p, i) => (p.isPr ? [i] : [])))}
        describe={(i) => {
          const point = points[i];
          if (!point) return null;
          const { weightKg, reps, rpe } = point.topSet;
          return (
            <>
              <p className="font-mono tabular-nums">
                Top set {weightKg} kg × {reps}
                {rpe === null ? "" : ` @ RPE ${rpe}`}
              </p>
              {point.isPr && (
                <p className="font-semibold text-strength">Personal record</p>
              )}
            </>
          );
        }}
      />
    </div>
  );
}
