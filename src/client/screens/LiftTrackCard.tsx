import { useState } from "react";
import type { LiftTrackSyncResult } from "../../core/lifttrack-view";
import { disconnectLiftTrack, fetchLiftTrackStatus, syncLiftTrackNow } from "../api";
import { RemoteStatus, useRemote } from "../components/useRemote";
import { formatAge } from "../format";
import { CARD, SECONDARY_BUTTON } from "../styles";

const CONNECT_URL = "/api/v1/auth/lifttrack";

function resultText(result: LiftTrackSyncResult): string {
  switch (result.status) {
    case "synced":
      return `${result.newSessions} new session${result.newSessions === 1 ? "" : "s"}`;
    case "not-connected":
      return "Not connected";
    case "expired":
      return "LiftTrack ended the link. Connect again to keep syncing.";
    case "failed":
      return `Sync failed: ${result.detail}`;
  }
}

/** Links LiftTrack so workouts arrive by themselves every few hours. */
export function LiftTrackCard({ nowMs }: { nowMs: () => number }) {
  const { state, reload } = useRemote(fetchLiftTrackStatus, "LiftTrack status");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LiftTrackSyncResult | null>(null);

  const syncNow = () => {
    setBusy(true);
    syncLiftTrackNow().then(
      (r) => {
        setResult(r);
        setBusy(false);
        reload();
      },
      (error: unknown) => {
        console.error("LiftTrack sync failed", error);
        setResult({ status: "failed", detail: "the app could not be reached" });
        setBusy(false);
      },
    );
  };
  const disconnect = () => {
    disconnectLiftTrack().then(
      () => {
        setResult(null);
        reload();
      },
      (error: unknown) => {
        console.error("LiftTrack disconnect failed", error);
      },
    );
  };

  return (
    <section aria-labelledby="lifttrack-heading" className={CARD}>
      <h2 id="lifttrack-heading" className="text-sm font-bold tracking-wide uppercase">
        <span className="text-strength">Lifts</span> · LiftTrack
      </h2>
      {state.kind !== "ready" ? (
        <RemoteStatus state={state} what="LiftTrack status" onRetry={reload} />
      ) : !state.data.connected ? (
        <>
          <p className="text-sm text-muted">Connect once and your workouts, planned sets and schedule arrive by themselves.</p>
          <a href={CONNECT_URL} className={`self-start ${SECONDARY_BUTTON}`}>
            Connect LiftTrack
          </a>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">
            {state.data.syncedAtUtc === null
              ? "Connected, not synced yet."
              : `Synced ${formatAge((nowMs() - Date.parse(state.data.syncedAtUtc)) / 1000)}. Syncs every 3 hours.`}
          </p>
          {result && (
            <p role="status" className="text-sm">
              {resultText(result)}
            </p>
          )}
          {result?.status === "expired" && (
            <a href={CONNECT_URL} className={`self-start ${SECONDARY_BUTTON}`}>
              Connect again
            </a>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={syncNow}>
              {busy ? "Syncing…" : "Sync now"}
            </button>
            <button type="button" className={SECONDARY_BUTTON} onClick={disconnect}>
              Disconnect
            </button>
          </div>
        </>
      )}
    </section>
  );
}
