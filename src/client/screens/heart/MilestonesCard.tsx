import {
  aerobicMilestones,
  type CardioSession,
  type Longest,
} from "../../../core/heart";

function Tile({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-md border border-line p-3">
      <p className="text-xs text-muted uppercase">{label}</p>
      <p className="font-mono text-lg font-bold text-cardio tabular-nums">
        {value}
      </p>
      <p className="font-mono text-xs text-muted tabular-nums">{detail}</p>
    </div>
  );
}

const longestText = (best: Longest | null, unit: "km" | "m") =>
  best === null
    ? "None yet"
    : unit === "km"
      ? `${(best.distanceM / 1000).toFixed(1)} km`
      : `${Math.round(best.distanceM)} m`;

export function MilestonesCard({
  sessions,
  today,
}: {
  sessions: CardioSession[];
  today: string;
}) {
  const { longestRun, longestSwim, monthlyMinutes } =
    aerobicMilestones(sessions);
  const thisMonth =
    monthlyMinutes.find((m) => m.month === today.slice(0, 7))?.minutes ?? 0;
  const best = monthlyMinutes.reduce(
    (top, m) => (m.minutes > top.minutes ? m : top),
    { month: "", minutes: 0 },
  );
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Tile
        label="Longest run"
        value={longestText(longestRun, "km")}
        detail={longestRun?.date ?? "No runs synced"}
      />
      <Tile
        label="Longest swim"
        value={longestText(longestSwim, "m")}
        detail={longestSwim?.date ?? "No swims synced"}
      />
      <Tile
        label="Aerobic minutes this month"
        value={String(thisMonth)}
        detail={
          best.month
            ? `Best month ${best.month}: ${best.minutes}`
            : "No sessions synced"
        }
      />
    </div>
  );
}
