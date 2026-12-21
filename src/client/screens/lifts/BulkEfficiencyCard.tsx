import {
  bulkEfficiency,
  type BodyweightEntry,
  type LiftSet,
} from "../../../core/lifts";
import { LineChart } from "../../components/LineChart";

export function BulkEfficiencyCard({
  sets,
  anchors,
  bodyweights,
}: {
  sets: LiftSet[];
  anchors: string[];
  bodyweights: BodyweightEntry[];
}) {
  const weeks = bulkEfficiency(sets, anchors, bodyweights);
  if (weeks.length < 2)
    return (
      <p className="text-sm text-muted">
        Needs at least 2 weeks of lifting in this timeframe.
      </p>
    );
  const last = weeks.at(-1);
  const gap =
    last && last.bodyweightIndex !== null
      ? Math.round((last.strengthIndex - last.bodyweightIndex) * 10) / 10
      : null;
  return (
    <div className="flex flex-col gap-3">
      {gap !== null && (
        <p className="text-sm">
          Strength is{" "}
          <span className="font-mono font-bold tabular-nums">
            {Math.abs(gap)}
          </span>{" "}
          points {gap >= 0 ? "ahead of" : "behind"} body weight since the first
          week.
        </p>
      )}
      <LineChart
        title="Weekly strength index and body weight, both indexed to 100 at the first week"
        xLabels={weeks.map((w) => w.weekStart)}
        series={[
          {
            name: "Strength",
            values: weeks.map((w) => w.strengthIndex),
            strokeClass: "stroke-strength",
          },
          {
            name: "Body weight",
            values: weeks.map((w) => w.bodyweightIndex),
            strokeClass: "stroke-muted",
            dashed: true,
          },
        ]}
        formatY={(v) => v.toFixed(0)}
      />
    </div>
  );
}
