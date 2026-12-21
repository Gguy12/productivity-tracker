import { useCallback, useEffect, useState } from "react";
import { isOutOfDate } from "../../core/freshness";
import type { Recovery, TodayView, Workout } from "../../core/today";
import { fetchToday } from "../api";
import { formatAge, formatDayLabel, formatSetsAndLoad, formatSleep } from "../format";

const MAX_DATA_AGE_SEC = 24 * 3600;

type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; view: TodayView };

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
      <p role="status" className="text-muted">
        Loading today…
      </p>
    );
  }

  if (state.kind === "error") {
    return (
      <div role="alert" className="flex flex-col gap-4">
        <p className="text-lg font-bold">Couldn't load today.</p>
        <p className="text-muted">Check your connection, then try again.</p>
        <button
          type="button"
          onClick={retry}
          className="min-h-11 rounded-md bg-accent px-6 font-bold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text"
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

  return (
    <div className="flex flex-col gap-10">
      {isOutOfDate(syncedAt, now, MAX_DATA_AGE_SEC) && (
        <p className="rounded-md bg-surface px-4 py-3 text-warning">
          <span aria-hidden="true">⚠ </span>Out of date: last synced {syncAge}.
        </p>
      )}
      <WorkoutSection date={view.date} workout={view.workout} />
      <RecoverySection recovery={view.recovery} />
      <p className="text-sm text-muted">Synced {syncAge}</p>
    </div>
  );
}

function WorkoutSection({ date, workout }: { date: string; workout: Workout | null }) {
  return (
    <section className="flex flex-col gap-4">
      <p className="text-sm text-muted">{formatDayLabel(date)}</p>
      <h1 className="text-display leading-tight font-bold">{workout?.name ?? "Rest day"}</h1>
      {workout === null ? (
        <p className="text-muted">Nothing planned today. Rest, or add a session to your plan.</p>
      ) : (
        workout.exercises.length > 0 && (
          <ul className="flex flex-col gap-3">
            {workout.exercises.map((exercise) => (
              <li key={exercise.name} className="flex items-baseline justify-between gap-4">
                <span>{exercise.name}</span>
                <span className="font-bold tabular-nums">{formatSetsAndLoad(exercise)}</span>
              </li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}

function RecoverySection({ recovery }: { recovery: Recovery | null }) {
  return (
    <section aria-labelledby="recovery-heading" className="flex flex-col gap-3">
      <h2 id="recovery-heading" className="text-lg font-bold">
        Last night
      </h2>
      {recovery === null ? (
        <p className="text-muted">No recovery data for last night.</p>
      ) : (
        <dl className="grid grid-cols-2 gap-4">
          <Stat label="Sleep" value={recovery.sleepDurationSec === null ? null : formatSleep(recovery.sleepDurationSec)} />
          <Stat
            label="Resting heart rate"
            value={recovery.restingHeartRateBpm === null ? null : `${recovery.restingHeartRateBpm} bpm`}
          />
        </dl>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={value === null ? "text-muted" : "text-lg font-bold tabular-nums"}>{value ?? "Missing"}</dd>
    </div>
  );
}
