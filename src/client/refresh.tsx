import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { RefreshResult } from "../core/schedule";
import { refreshAll } from "./api";

export type RefreshState = { kind: "idle" | "updating" | "failed" } | { kind: "done"; result: RefreshResult };

const RefreshContext = createContext<RefreshState>({ kind: "idle" });

/** Pulls fresh data once when the app opens (so also right after signing in), and shares how it went. */
export function RefreshOnOpen({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RefreshState>({ kind: "updating" });
  useEffect(() => {
    refreshAll().then(
      (result) => {
        setState({ kind: "done", result });
      },
      (error: unknown) => {
        console.error("Refreshing on open failed", error);
        setState({ kind: "failed" });
      },
    );
  }, []);
  return <RefreshContext value={state}>{children}</RefreshContext>;
}

export function useRefreshState(): RefreshState {
  return useContext(RefreshContext);
}
