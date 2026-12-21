import { useCallback, useEffect, useState, type ReactNode } from "react";
import { addDays } from "../../core/dates";
import { sessionsOf, topExercises, type MuscleGroup } from "../../core/lifts";
import type { LiftsView } from "../../core/lifts-view";
import { fetchLifts } from "../api";
import { Chip } from "../components/fields";
import { CARD, PRIMARY_BUTTON } from "../styles";
import { AnchorLiftCard } from "./lifts/AnchorLiftCard";
import { BulkEfficiencyCard } from "./lifts/BulkEfficiencyCard";
import { ImportCard, type ImportState } from "./lifts/ImportCard";
import { MuscleSettings } from "./lifts/MuscleSettings";
import { MuscleVolumeCard } from "./lifts/MuscleVolumeCard";
import { SessionsTable } from "./lifts/SessionsTable";

const TIMEFRAMES = [
  { label: "4W", days: 28 },
  { label: "12W", days: 84 },
  { label: "6M", days: 182 },
  { label: "All", days: null },
] as const;
type Timeframe = (typeof TIMEFRAMES)[number]["label"];
const ANCHOR_COUNT = 6;

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; view: LiftsView };

function useLifts() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    fetchLifts().then(
      (view) => {
        if (!cancelled) setState({ kind: "ready", view });
      },
      (error: unknown) => {
        console.error("Loading lifts failed", error);
        if (!cancelled) setState({ kind: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);
  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);
  return { state, reload };
}

function Card({ id, domain, title, className = "", children }: { id: string; domain: string; title: string; className?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${CARD} ${className}`}>
      <h2 id={id} className="text-sm font-bold tracking-wide uppercase">
        <span className="text-strength">{domain}</span> · {title}
      </h2>
      {children}
    </section>
  );
}

export function LiftsScreen() {
  const { state, reload } = useLifts();
  const [timeframe, setTimeframe] = useState<Timeframe>("12W");
  const [importState, setImportState] = useState<ImportState>({ kind: "idle" });

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading lifts…
      </p>
    );
  }
  if (state.kind === "error") {
    return (
      <div role="alert" className={CARD}>
        <p className="font-semibold">Couldn't load your lifts.</p>
        <p className="text-sm text-muted">Check your connection, then try again.</p>
        <button type="button" onClick={reload} className={`self-start ${PRIMARY_BUTTON}`}>
          Try again
        </button>
      </div>
    );
  }

  const { view } = state;
  const days = TIMEFRAMES.find((t) => t.label === timeframe)?.days ?? null;
  const since = days === null ? null : addDays(view.today, -days);
  const sets = since === null ? view.sets : view.sets.filter((s) => s.date >= since);
  const bodyweights = view.bodyweights;
  const anchors = topExercises(sets, ANCHOR_COUNT);
  const groupOf: Partial<Record<string, MuscleGroup>> = Object.fromEntries(
    view.muscleGroups.flatMap((m) => (m.muscleGroup === null ? [] : [[m.exerciseName, m.muscleGroup]])),
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-base font-bold tracking-wide uppercase">
          <span className="text-strength">Strength</span> · Lift progress
        </h1>
        <div role="group" aria-label="Timeframe" className="flex gap-2">
          {TIMEFRAMES.map((t) => (
            <Chip key={t.label} label={t.label} pressed={t.label === timeframe} onToggle={() => { setTimeframe(t.label); }} />
          ))}
        </div>
      </header>

      {view.sets.length === 0 ? (
        <Card id="import-heading" domain="LiftTrack" title="Import your training">
          <p className="text-sm">No lifts yet. Import LiftTrack's CSV export to fill this tab.</p>
          <ImportCard state={importState} setState={setImportState} onImported={reload} />
        </Card>
      ) : (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-12">
            <Card id="anchor-heading" domain="Strength" title="Anchor lifts" className="lg:col-span-8">
              <AnchorLiftCard sets={sets} anchors={anchors} bodyweights={bodyweights} />
            </Card>
            <Card id="bulk-heading" domain="Bulk" title="Is the weight turning into strength?" className="lg:col-span-4">
              <BulkEfficiencyCard sets={sets} anchors={anchors} bodyweights={bodyweights} />
            </Card>
          </div>
          <Card id="volume-heading" domain="Volume" title="Working sets per muscle, last 7 days">
            <MuscleVolumeCard sets={view.sets} groupOf={groupOf} targets={view.targets} today={view.today} />
          </Card>
          <Card id="sessions-heading" domain="Log" title="Recent sessions">
            <SessionsTable sessions={sessionsOf(sets)} />
          </Card>
          <Card id="settings-heading" domain="Setup" title="Import and muscle groups">
            <ImportCard state={importState} setState={setImportState} onImported={reload} />
            <details className="flex flex-col gap-3">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Muscle groups and weekly targets</summary>
              <MuscleSettings view={view} onSaved={reload} />
            </details>
          </Card>
        </>
      )}
    </div>
  );
}
