import { useCallback, useEffect, useState, type ReactNode } from "react";
import { isoWeekOf } from "../../core/dates";
import { isOutOfDate } from "../../core/freshness";
import type { Recovery, TodayView, Workout } from "../../core/today";
import { fetchToday } from "../api";
import {
  formatAge,
  formatDayLabel,
  formatSetsAndLoad,
  formatSleep,
} from "../format";
import { PRIMARY_BUTTON } from "../styles";

const MAX_DATA_AGE_SEC = 24 * 3600;

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; view: TodayView };

function useToday() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchToday().then(
      (view) => {
        if (!cancelled) setState({ kind: "ready", view });
      },
      (error: unknown) => {
        console.error("Loading today failed", error);
        if (!cancelled) setState({ kind: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}

export function TodayScreen() {
  const { state, retry } = useToday();

  if (state.kind === "loading") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading today…
      </p>
    );
  }

  if (state.kind === "error") {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5"
      >
        <p className="font-semibold">Couldn't load today.</p>
        <p className="text-sm text-muted">
          Check your connection, then try again.
        </p>
        <button
          type="button"
          onClick={retry}
          className={`mt-2 self-start ${PRIMARY_BUTTON}`}
        >
          Try again
        </button>
      </div>
    );
  }

  return <TodayReady view={state.view} />;
}

function TodayReady({ view }: { view: TodayView }) {
  const now = new Date();
  const syncedAt = new Date(view.syncedAt);
  const syncAge = formatAge((now.getTime() - syncedAt.getTime()) / 1000);
  const outOfDate = isOutOfDate(syncedAt, now, MAX_DATA_AGE_SEC);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-base font-bold tracking-wide uppercase">
            Today · W{isoWeekOf(view.date)}
          </p>
          <p className="text-xs tracking-wide text-muted uppercase">
            {formatDayLabel(view.date)}
          </p>
        </div>
        <SyncBadge outOfDate={outOfDate} syncAge={syncAge} />
      </header>
      {outOfDate && (
        <p className="rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          <span aria-hidden="true">⚠ </span>Out of date: last synced {syncAge}.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <WorkoutCard workout={view.workout} />
        <RecoveryCard recovery={view.recovery} />
      </div>
    </div>
  );
}

function SyncBadge({
  outOfDate,
  syncAge,
}: {
  outOfDate: boolean;
  syncAge: string;
}) {
  return (
    <p className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 py-1.5 font-mono text-xs text-muted">
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${outOfDate ? "bg-warning" : "bg-cardio"}`}
      />
      Synced {syncAge}
    </p>
  );
}

function Card({
  labelledBy,
  className,
  children,
}: {
  labelledBy: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={`flex flex-col gap-4 rounded-md border border-line bg-surface p-5 ${className}`}
    >
      {children}
    </section>
  );
}

/** "DOMAIN · TITLE" heading, the domain word in its color. */
function CardHeading({
  id,
  domain,
  domainClass,
  title,
}: {
  id: string;
  domain: string;
  domainClass: string;
  title: string;
}) {
  return (
    <h2 id={id} className="text-sm font-bold tracking-wide uppercase">
      <span className={domainClass}>{domain}</span> · {title}
    </h2>
  );
}

function WorkoutCard({ workout }: { workout: Workout | null }) {
  return (
    <Card labelledBy="session-heading" className="lg:col-span-7">
      <CardHeading
        id="session-heading"
        domain="Session"
        domainClass="text-strength"
        title="Today's plan"
      />
      <h1 className="text-display leading-tight font-bold tracking-tight">
        {workout?.name ?? "Rest day"}
      </h1>
      {workout === null ? (
        <p className="text-sm text-muted">
          Nothing planned today. Rest, or add a session to your plan.
        </p>
      ) : (
        workout.exercises.length > 0 && (
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {workout.exercises.map((exercise) => (
              <li
                key={exercise.name}
                className="flex items-baseline justify-between gap-4 py-3"
              >
                <span>{exercise.name}</span>
                <span className="font-mono text-sm text-strength tabular-nums">
                  {formatSetsAndLoad(exercise)}
                </span>
              </li>
            ))}
          </ul>
        )
      )}
    </Card>
  );
}

function RecoveryCard({ recovery }: { recovery: Recovery | null }) {
  return (
    <Card labelledBy="recovery-heading" className="lg:col-span-5">
      <CardHeading
        id="recovery-heading"
        domain="Recovery"
        domainClass="text-cardio"
        title="Last night"
      />
      {recovery === null ? (
        <p className="text-sm text-muted">No recovery data for last night.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-3">
          <MetricTile
            label="Sleep"
            dotClass="bg-text"
            valueClass="text-text"
            value={
              recovery.sleepDurationSec === null
                ? null
                : formatSleep(recovery.sleepDurationSec)
            }
          />
          <MetricTile
            label="Resting heart rate"
            dotClass="bg-cardio"
            valueClass="text-cardio"
            value={
              recovery.restingHeartRateBpm === null
                ? null
                : `${recovery.restingHeartRateBpm} bpm`
            }
          />
        </dl>
      )}
    </Card>
  );
}

function MetricTile(props: {
  label: string;
  dotClass: string;
  valueClass: string;
  value: string | null;
}) {
  const { label, dotClass, valueClass, value } = props;
  return (
    <div className="flex flex-col gap-1 rounded-md border border-line bg-bg/40 p-3">
      <dt className="flex items-center gap-1.5 text-xs tracking-wide text-muted uppercase">
        <span
          aria-hidden="true"
          className={`size-1.5 shrink-0 rounded-full ${dotClass}`}
        />
        {label}
      </dt>
      <dd
        className={
          value === null
            ? "text-sm text-muted"
            : `font-mono text-lg font-semibold whitespace-nowrap tabular-nums max-[400px]:text-base ${valueClass}`
        }
      >
        {value ?? "Missing"}
      </dd>
    </div>
  );
}
