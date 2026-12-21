export type SyncState = "idle" | "saving" | "saved" | "waiting";

const TEXT: Record<SyncState, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  waiting: "Saved on this device. It will sync when you're back online.",
};

export function SyncNote({ state }: { state: SyncState }) {
  return (
    <p
      role="status"
      className={`text-right text-xs ${state === "waiting" ? "text-warning" : "text-muted"}`}
    >
      {TEXT[state]}
    </p>
  );
}
