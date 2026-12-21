import { fetchSyncStatus } from "../api";
import { formatAge } from "../format";
import { useRemote } from "./useRemote";

function age(atUtc: string | null, nowMs: number): string {
  if (atUtc === null) return "never";
  return formatAge((nowMs - Date.parse(atUtc)) / 1000);
}

/** When Garmin and LiftTrack data last arrived, so stale data is obvious. */
export function SyncStatusNote({ nowMs }: { nowMs: () => number }) {
  const { state } = useRemote(fetchSyncStatus, "sync status");
  if (state.kind === "loading") return null;
  if (state.kind === "error")
    return <p className="px-3 text-xs text-muted">Sync status unavailable</p>;
  const now = nowMs();
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 px-3 text-xs">
      <dt className="text-muted">Garmin</dt>
      <dd>{age(state.data.garminSyncedAtUtc, now)}</dd>
      <dt className="text-muted">LiftTrack</dt>
      <dd>{age(state.data.liftsImportedAtUtc, now)}</dd>
    </dl>
  );
}
