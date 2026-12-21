import { useState } from "react";
import { addDays } from "../../core/dates";
import { impossibleReasons, type CardioSession } from "../../core/heart";
import { fetchHeart } from "../api";
import { Card as BaseCard } from "../components/Card";
import { Chip } from "../components/fields";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatAge } from "../format";
import { DriftCard } from "./heart/DriftCard";
import { EfficiencyCard } from "./heart/EfficiencyCard";
import { IntensityCard } from "./heart/IntensityCard";
import { MilestonesCard } from "./heart/MilestonesCard";
import { RecoveryCard } from "./heart/RecoveryCard";
import { SwimsTable } from "./heart/SwimsTable";

const SPORTS = [
  { label: "All", sport: null },
  { label: "Run", sport: "RUN" },
  { label: "Swim", sport: "SWIM" },
] as const;
const TIMEFRAMES = [
  { label: "4W", days: 28 },
  { label: "12W", days: 84 },
  { label: "6M", days: 182 },
  { label: "1Y", days: 365 },
] as const;
type SportFilter = (typeof SPORTS)[number]["label"];
type Timeframe = (typeof TIMEFRAMES)[number]["label"];

function Card(props: Omit<Parameters<typeof BaseCard>[0], "domainClass">) {
  return <BaseCard {...props} domainClass="text-cardio" />;
}

function SyncAge({
  syncedAtUtc,
  now,
}: {
  syncedAtUtc: string | null;
  now: Date;
}) {
  if (syncedAtUtc === null)
    return <p className="text-xs text-muted">Garmin has not synced yet.</p>;
  const ageSec = (now.getTime() - new Date(syncedAtUtc).getTime()) / 1000;
  return (
    <p className="text-xs text-muted">Garmin synced {formatAge(ageSec)}.</p>
  );
}

function FlaggedSessions({
  flagged,
}: {
  flagged: { session: CardioSession; reasons: string[] }[];
}) {
  return (
    <div
      role="note"
      className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
    >
      <p className="font-semibold">
        Left out of the charts because the numbers can't be right:
      </p>
      <ul className="mt-1 list-inside list-disc">
        {flagged.map(({ session, reasons }) => (
          <li key={session.activityId}>
            <span className="font-mono tabular-nums">{session.date}</span>{" "}
            {session.sport === "RUN" ? "run" : "swim"}: {reasons.join(", ")}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HeartScreen({ now = new Date() }: { now?: Date }) {
  const { state, reload } = useRemote(fetchHeart, "heart data");
  const [sportFilter, setSportFilter] = useState<SportFilter>("All");
  const [timeframe, setTimeframe] = useState<Timeframe>("12W");
  if (state.kind !== "ready")
    return <RemoteStatus state={state} what="heart data" onRetry={reload} />;

  const view = state.data;
  const sport = SPORTS.find((s) => s.label === sportFilter)?.sport ?? null;
  const days = TIMEFRAMES.find((t) => t.label === timeframe)?.days ?? 84;
  const since = addDays(view.today, -days);
  const checked = view.sessions.map((session) => ({
    session,
    reasons: impossibleReasons(session),
  }));
  const flagged = checked.filter((c) => c.reasons.length > 0);
  const valid = checked
    .filter((c) => c.reasons.length === 0)
    .map((c) => c.session);
  const shown = valid.filter(
    (s) => s.date >= since && (sport === null || s.sport === sport),
  );
  const liftDates = new Set(view.liftDates);
  const showRuns = sport !== "SWIM";
  const showSwims = sport !== "RUN";
  const nothingYet =
    view.sessions.length === 0 &&
    view.recovery.every((d) => d.hrvMs === null && d.restingHrBpm === null);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-base font-bold tracking-wide uppercase">
            <span className="text-cardio">Cardio</span> · Heart progress
          </h1>
          <SyncAge syncedAtUtc={view.garminSyncedAtUtc} now={now} />
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Sport" className="flex gap-2">
            {SPORTS.map((s) => (
              <Chip
                key={s.label}
                label={s.label}
                pressed={s.label === sportFilter}
                onToggle={() => {
                  setSportFilter(s.label);
                }}
              />
            ))}
          </div>
          <div role="group" aria-label="Timeframe" className="flex gap-2">
            {TIMEFRAMES.map((t) => (
              <Chip
                key={t.label}
                label={t.label}
                pressed={t.label === timeframe}
                onToggle={() => {
                  setTimeframe(t.label);
                }}
              />
            ))}
          </div>
        </div>
      </header>

      {nothingYet ? (
        <Card id="setup-heading" domain="Garmin" title="Connect your watch">
          <p className="text-sm">
            No Garmin data yet. Runs, swims, HRV and resting heart rate appear
            here after the first sync.
          </p>
          <p className="text-sm text-muted">
            The sync runs on your PC with your Garmin Personal API key. Claude
            can set it up for you.
          </p>
        </Card>
      ) : (
        <>
          {flagged.length > 0 && <FlaggedSessions flagged={flagged} />}
          {showRuns && (
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Card id="efficiency-heading" domain="Aerobic" title="Efficiency">
                <EfficiencyCard sessions={shown} />
              </Card>
              <Card id="drift-heading" domain="Aerobic" title="Cardiac drift">
                <DriftCard sessions={shown} liftDates={liftDates} />
              </Card>
            </div>
          )}
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card
              id="intensity-heading"
              domain="Intensity"
              title="Easy, middle, hard per week"
            >
              <IntensityCard sessions={shown} />
            </Card>
            <Card id="recovery-heading" domain="Recovery" title="Last 30 days">
              <RecoveryCard recovery={view.recovery} today={view.today} />
            </Card>
          </div>
          {showSwims && (
            <Card id="swims-heading" domain="Swim" title="Recent swims">
              <SwimsTable swims={shown.filter((s) => s.sport === "SWIM")} />
            </Card>
          )}
          <Card id="milestones-heading" domain="Milestones" title="All time">
            <MilestonesCard sessions={valid} today={view.today} />
          </Card>
        </>
      )}
    </div>
  );
}
