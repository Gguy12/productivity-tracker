import { focusItems, workingSetsLast7Days, type FocusItem } from "../../core/focus";
import { consistencyWeeks, freeDayThisWeek, thisWeek, weightSignal, trendWeeks } from "../../core/signals";
import { fetchHome } from "../api";
import { Card } from "../components/Card";
import { LineChart } from "../components/LineChart";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatShortDay, formatWeekday } from "../format";
import { useEffect } from "react";
import { UpdateNote } from "../components/UpdateNote";
import { useRefreshState } from "../refresh";
import { CheckInStrip } from "./CheckInStrip";
import { signalInputsOf } from "./ChangesScreen";

/** Home: readiness, the goals this week is behind on, this week's workouts and planned against done. Trends live in Trends. */
export function HomeScreen() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Home</h1>
      <UpdateNote state={useRefreshState()} nowMs={nowMs} />
      <CheckInStrip />
      <HomeWeek />
    </div>
  );
}

const nowMs = () => Date.now();

function HomeWeek() {
  const { state, reload } = useRemote(fetchHome, "week");
  const refresh = useRefreshState();
  // New LiftTrack sessions arrived after Home loaded: load it again so they count.
  const pulledNew = refresh.kind === "done" && refresh.result.liftTrack === "synced";
  useEffect(() => {
    if (pulledNew) reload();
  }, [pulledNew, reload]);
  if (state.kind !== "ready") return <RemoteStatus state={state} what="week" onRetry={reload} />;
  const view = state.data;
  if (view.sets.length === 0 && view.sessions.length === 0 && view.days.length === 0) return <NoDataYet />;

  const inputs = signalInputsOf(view);
  const week = thisWeek(inputs, view.goals);
  const focus = focusItems({
    today: view.today,
    plan: view.plan,
    liftTrackGoal: week.goal,
    liftSessionsDone: week.liftSessions,
    cardioSessionsDone: week.done - week.liftSessions,
    deepWorkBlocksDone: view.deepWorkBlocksThisWeek,
    muscleSets: workingSetsLast7Days(view.sets, view.muscleGroups, view.today),
    muscleTargets: view.muscleTargets,
    weight: weightSignal(view.days, trendWeeks(view.today)),
  });
  return (
    <div className="flex flex-col gap-4">
      <FocusCard items={focus} />
      <ThisWeekCard week={week} />
      {week.missed.length > 0 && <BackOnTrackCard week={week} freeDay={freeDayThisWeek(view.scheduled, view.today)} />}
      <ConsistencyCard weeks={consistencyWeeks(inputs, view.goals)} />
    </div>
  );
}

function FocusCard({ items }: { items: FocusItem[] }) {
  return (
    <Card id="focus-heading" domain="Goals" title="Focus on" domainClass="text-warning">
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing is behind this week.</p>
      ) : (
        <ul className="flex flex-col gap-3 text-sm">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-0.5">
              {item.href === undefined ? (
                <span className="font-semibold">{item.title}</span>
              ) : (
                <a href={item.href} className="self-start font-semibold text-protocol underline">
                  {item.title}
                </a>
              )}
              <span className="text-muted">{item.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function NoDataYet() {
  return (
    <Card id="nodata-heading" domain="Trends" title="No data yet" domainClass="text-protocol">
      <p className="text-sm text-muted">Connect LiftTrack, and sync Garmin, so Home can show how this week is going.</p>
      <a href="#account" className="self-start text-sm font-semibold text-protocol underline">
        Open Account to connect
      </a>
    </Card>
  );
}

function ThisWeekCard({ week }: { week: ReturnType<typeof thisWeek> }) {
  const left = week.goal === null ? null : Math.max(week.goal - week.done, 0);
  return (
    <Card id="week-heading" domain="This week" title="Workouts" domainClass="text-protocol">
      <p className="font-mono text-4xl tabular-nums">
        {week.done}
        {week.goal !== null && <span className="text-muted"> of {week.goal}</span>}
        <span className="font-sans text-base text-muted"> done</span>
      </p>
      <p className="text-sm text-muted">
        {week.goal === null ? "No weekly goal in LiftTrack yet." : left === 0 ? "Goal reached this week." : `${left} to go, ${week.daysLeft} day${week.daysLeft === 1 ? "" : "s"} left.`}
      </p>
      <p className="text-sm">
        {week.next === null ? "Nothing planned next in LiftTrack." : `Next: ${week.next.workoutName}, ${formatWeekday(week.next.date)}.`}
      </p>
      {week.lastWeek.goal !== null && week.lastWeek.done < week.lastWeek.goal && (week.goal === null || week.done < week.goal) && (
        <p role="note" className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          Last week was {week.lastWeek.done} of {week.lastWeek.goal}. Missing once is normal; don't make it two weeks in a row.
        </p>
      )}
    </Card>
  );
}

function BackOnTrackCard({ week, freeDay }: { week: ReturnType<typeof thisWeek>; freeDay: string | null }) {
  return (
    <Card id="back-heading" domain="This week" title="Get back on track" domainClass="text-warning">
      <ul className="flex flex-col gap-2 text-sm">
        {week.missed.map((w) => (
          <li key={`${w.date}-${w.workoutName}`}>
            <span className="font-semibold">Missed {w.workoutName}</span> on {formatWeekday(w.date)}.{" "}
            {freeDay === null
              ? "The rest of the week is full: do a shorter version on your next day, or skip it and keep the plan."
              : `${formatWeekday(freeDay)} is free: move it there, or do a shorter version.`}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ConsistencyCard({ weeks }: { weeks: ReturnType<typeof consistencyWeeks> }) {
  return (
    <Card id="consistency-heading" domain="Consistency" title="Planned against done, 12 weeks" domainClass="text-protocol">
      <LineChart
        title="Workouts done each week against the LiftTrack goal"
        xLabels={weeks.map((w) => formatShortDay(w.weekStart))}
        series={[
          { name: "Done", values: weeks.map((w) => w.done), strokeClass: "stroke-protocol" },
          { name: "Goal", values: weeks.map((w) => w.goal), strokeClass: "stroke-muted", dashed: true },
        ]}
        formatY={(v) => String(Math.round(v))}
      />
    </Card>
  );
}
