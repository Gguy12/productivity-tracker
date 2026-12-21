import { useCallback, useEffect, useState } from "react";
import { CARD, PRIMARY_BUTTON } from "../styles";

export type RemoteState<T> =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; data: T };

/** Loads data once, and again on reload(). */
export function useRemote<T>(load: () => Promise<T>, what: string) {
  const [state, setState] = useState<RemoteState<T>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (data) => {
        if (!cancelled) setState({ kind: "ready", data });
      },
      (error: unknown) => {
        console.error(`Loading ${what} failed`, error);
        if (!cancelled) setState({ kind: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt, load, what]);
  const reload = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);
  return { state, reload };
}

/** What to show while loading or after a failure. */
export function RemoteStatus({
  state,
  what,
  onRetry,
}: {
  state: { kind: "loading" | "error" };
  what: string;
  onRetry: () => void;
}) {
  if (state.kind === "loading") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading {what}…
      </p>
    );
  }
  return (
    <div role="alert" className={CARD}>
      <p className="font-semibold">Couldn't load your {what}.</p>
      <p className="text-sm text-muted">
        Check your connection, then try again.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={`self-start ${PRIMARY_BUTTON}`}
      >
        Try again
      </button>
    </div>
  );
}
