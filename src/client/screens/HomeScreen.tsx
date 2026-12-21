import { consistencyWeeks, dataToCheck, freeDayThisWeek, groupSignals, signals, thisWeek, type Signal, type SignalInputs } from "../../core/signals";
import type { HomeView } from "../../core/home-view";
import { fetchHome } from "../api";
import { Card } from "../components/Card";
import { LineChart } from "../components/LineChart";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatShortDay, formatWeekday } from "../format";
import { CheckInStrip } from "./CheckInStrip";
import { SignalChart } from "./home/SignalChart";

const inputsOf = (view: HomeView): SignalInputs => ({
  today: view.today,
  sets: view.sets,
  sessions: view.sessions,
  days: view.days,
  scheduled: view.scheduled,
  muscleGroups: view.muscleGroups,
});

/** Home: what to do this week, what is slipping, what is going exceptionally, and planned against done. */
export function HomeScreen() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Home</h1>
      <CheckInStrip />
      <HomeTrends />
    </div>
  );
}

function HomeTrends() {
  const { state, reload } = useRemote(fetchHome, "trends");
  if (state.kind !== "ready") return <RemoteStatus state={state} what="trends" onRetry={reload} />;
  const view = state.data;
  if (view.sets.length === 0 && view.sessions.length === 0 && view.days.length === 0) return <NoDataYet />;

  const inputs = inputsOf(view);
  const groups = groupSignals(signals(inputs));
  const week = thisWeek(inputs, view.goals);
  const toCheck = dataToCheck(view.sessions, view.today);
  return (
    <div className="flex flex-col gap-4">
      <ThisWeekCard week={week} />
      {week.missed.length > 0 && <BackOnTrackCard week={week} freeDay={freeDayThisWeek(view.scheduled, view.today)} />}
      <SignalGroupCard id="slipping-heading" title="Slipping" domainClass="text-bad" signals={groups.slipping} none="Nothing is slipping against your usual weeks." />
      <SignalGroupCard id="exceptional-heading" title="Exceptional" domainClass="text-good" signals={groups.exceptional} none="Nothing is well above your usual weeks yet." />
      <ConsistencyCard weeks={consistencyWeeks(inputs, view.goals)} />
      {toCheck.length > 0 && (
        <Card id="check-heading" domain="Data" title="Numbers to check" domainClass="text-warning">
          <p className="text-sm text-muted">These can't be right, so they stay out of the trends. Fix or delete them in Garmin.</p>
          <ul className="flex flex-col gap-1 text-sm">
            {toCheck.map((item) => (
              <li key={`${item.date}-${item.reasons.join()}`}>
                {item.what} on {formatWeekday(item.date)}: {item.reasons.join("; ")}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <SteadyList steady={groups.steady} notEnoughData={groups.notEnoughData} />
    </div>
  );
}

function NoDataYet() {
  return (
    <Card id="nodata-heading" domain="Trends" title="No data yet" domainClass="text-protocol">
      <p className="text-sm text-muted">Connect LiftTrack, and sync Garmin, so Home can show what is changing.</p>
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

function SignalGroupCard({ id, title, domainClass, signals: shown, none }: { id: string; title: string; domainClass: string; signals: Signal[]; none: string }) {
  return (
    <Card id={id} domain="Trends" title={title} domainClass={domainClass}>
      {shown.length === 0 ? <p className="text-sm text-muted">{none}</p> : shown.map((signal) => <SignalChart key={signal.id} signal={signal} />)}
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

function SteadyList({ steady, notEnoughData }: { steady: Signal[]; notEnoughData: Signal[] }) {
  if (steady.length + notEnoughData.length === 0) return null;
  return (
    <details className="rounded-md border border-line bg-surface p-5">
      <summary className="min-h-11 cursor-pointer text-sm font-bold tracking-wide uppercase">
        Trends · Steady and not enough data ({steady.length + notEnoughData.length})
      </summary>
      <ul className="mt-3 flex flex-col gap-2 text-sm">
        {[...steady, ...notEnoughData].map((signal) => (
          <li key={signal.id}>
            <span className="font-semibold">{signal.label}:</span> <span className="text-muted">{signal.why}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
