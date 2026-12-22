import type { RefreshResult } from "../../core/schedule";
import { formatAge } from "../format";
import type { RefreshState } from "../refresh";

const ago = (atUtc: string | null, nowMs: number) => (atUtc === null ? null : formatAge((nowMs - Date.parse(atUtc)) / 1000));

function liftTrackPart(result: RefreshResult, nowMs: number): string {
  switch (result.liftTrack) {
    case "not-connected":
      return "LiftTrack not connected";
    case "expired":
      return "LiftTrack needs connecting again in Account";
    case "failed":
      return `LiftTrack sync is failing, last update ${ago(result.liftTrackSyncedAtUtc, nowMs) ?? "never"}`;
    case "fresh":
    case "synced":
      return `LiftTrack ${ago(result.liftTrackSyncedAtUtc, nowMs) ?? "never"}`;
  }
}

function text(state: RefreshState, nowMs: number): string | null {
  switch (state.kind) {
    case "idle":
      return null;
    case "updating":
      return "Updating…";
    case "failed":
      return "Couldn't update. Showing saved data.";
    case "done": {
      const { result } = state;
      const garmin = ago(result.garminSyncedAtUtc, nowMs);
      const lead = result.liftTrack === "fresh" || result.liftTrack === "synced" ? "Updated. " : "";
      return `${lead}${liftTrackPart(result, nowMs)}, Garmin ${garmin ?? "never synced"}.`;
    }
  }
}

const needsAttention = (state: RefreshState) => state.kind === "done" && (state.result.liftTrack === "failed" || state.result.liftTrack === "expired");

/** A small line saying the app pulled fresh data when it opened, and how old each source is. */
export function UpdateNote({ state, nowMs }: { state: RefreshState; nowMs: () => number }) {
  const shown = text(state, nowMs());
  if (shown === null) return null;
  return (
    <p role="status" className={`text-xs ${needsAttention(state) ? "text-warning" : "text-muted"}`}>
      {shown}
    </p>
  );
}
