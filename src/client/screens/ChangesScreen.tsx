import type { HomeView } from "../../core/home-view";
import { dataToCheck, groupSignals, signals, type Signal, type SignalInputs } from "../../core/signals";
import { fetchHome } from "../api";
import { Card } from "../components/Card";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatWeekday } from "../format";
import { SignalChart } from "./home/SignalChart";

export const signalInputsOf = (view: HomeView): SignalInputs => ({
  today: view.today,
  sets: view.sets,
  sessions: view.sessions,
  days: view.days,
  scheduled: view.scheduled,
  muscleGroups: view.muscleGroups,
});

/** What is changing against the owner's usual weeks: slipping, exceptional, and the rest folded away. */
export function ChangesScreen() {
  const { state, reload } = useRemote(fetchHome, "trends");
  if (state.kind !== "ready") return <RemoteStatus state={state} what="trends" onRetry={reload} />;
  const view = state.data;
  if (view.sets.length === 0 && view.sessions.length === 0 && view.days.length === 0) {
    return (
      <Card id="changes-nodata-heading" domain="Trends" title="No data yet" domainClass="text-protocol">
        <p className="text-sm text-muted">Connect LiftTrack and sync Garmin to see what is changing.</p>
      </Card>
    );
  }
  const groups = groupSignals(signals(signalInputsOf(view)));
  const toCheck = dataToCheck(view.sessions, view.today);
  return (
    <div className="flex flex-col gap-4">
      <SignalGroupCard id="slipping-heading" title="Slipping" domainClass="text-bad" signals={groups.slipping} none="Nothing is slipping against your usual weeks." />
      <SignalGroupCard id="exceptional-heading" title="Exceptional" domainClass="text-good" signals={groups.exceptional} none="Nothing is well above your usual weeks yet." />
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

function SignalGroupCard({ id, title, domainClass, signals: shown, none }: { id: string; title: string; domainClass: string; signals: Signal[]; none: string }) {
  return (
    <Card id={id} domain="Trends" title={title} domainClass={domainClass}>
      {shown.length === 0 ? <p className="text-sm text-muted">{none}</p> : shown.map((signal) => <SignalChart key={signal.id} signal={signal} />)}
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
