import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { applyPatch, EMPTY_CHECK_IN, type CheckIn, type CheckInPatch, type CheckInView } from "../../core/checkin";
import { localDateKey } from "../../core/dates";
import { percentChange, readinessFor, type ReadinessStatus, type RecoveryBaseline } from "../../core/readiness";
import { CheckInRejectedError, fetchCheckIn, saveCheckIn } from "../api";
import { flushOutbox, pendingPatches, queuePatch } from "../checkin-outbox";

const FEELS = [1, 2, 3, 4, 5] as const;
const MIN_WEIGHT_KG = 20;
const MAX_WEIGHT_KG = 300;
const MISSING_RECOVERY: RecoveryBaseline = { hrv7dMs: null, hrvBaselineMs: null, restingHrBpm: null, restingHrBaselineBpm: null };

type SyncState = "idle" | "saving" | "saved" | "waiting";
type Loaded = { kind: "loading" } | { kind: "ready"; view: CheckInView; offline: boolean };

function deviceToday(): string {
  return localDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
}

async function send(date: string, patch: CheckInPatch): Promise<void> {
  try {
    await saveCheckIn(date, patch);
  } catch (error) {
    // Invalid data would be refused forever, so drop it instead of retrying.
    if (error instanceof CheckInRejectedError) {
      console.error("Server refused a check-in change; dropping it", error);
      return;
    }
    throw error;
  }
}

function withPending(view: CheckInView): CheckInView {
  return { ...view, checkIn: applyPatch(view.checkIn, pendingPatches()[view.date] ?? {}) };
}

function useCheckIn() {
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const [sync, setSync] = useState<SyncState>("idle");

  const flush = useCallback(async () => {
    setSync("saving");
    setSync((await flushOutbox(send)) ? "saved" : "waiting");
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchCheckIn().then(
      (view) => {
        if (!cancelled) setLoaded({ kind: "ready", view: withPending(view), offline: false });
      },
      (error: unknown) => {
        console.warn("Couldn't load today's check-in; working on this device", error);
        const view = { date: deviceToday(), checkIn: EMPTY_CHECK_IN, recovery: MISSING_RECOVERY };
        if (!cancelled) setLoaded({ kind: "ready", view: withPending(view), offline: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
    };
  }, [flush]);

  const change = useCallback(
    (patch: CheckInPatch) => {
      if (loaded.kind !== "ready") return;
      const { date } = loaded.view;
      setLoaded({ ...loaded, view: { ...loaded.view, checkIn: applyPatch(loaded.view.checkIn, patch) } });
      queuePatch(date, patch);
      void flush();
    },
    [loaded, flush],
  );

  return { loaded, sync, change };
}

export function CheckInStrip() {
  const { loaded, sync, change } = useCheckIn();

  if (loaded.kind === "loading") {
    return (
      <p role="status" className="text-sm text-muted">
        Loading check-in…
      </p>
    );
  }

  const { checkIn, recovery } = loaded.view;
  return (
    <section aria-labelledby="checkin-heading" className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
      <header className="flex items-baseline justify-between gap-3">
        <h2 id="checkin-heading" className="text-sm font-bold tracking-wide uppercase">
          <span className="text-cardio">Readiness</span> · Check-in
        </h2>
        <SyncNote state={sync} />
      </header>
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <FeelPicker feel={checkIn.feel} onPick={(feel) => { change({ feel }); }} />
          <Readiness feel={checkIn.feel} recovery={recovery} />
        </div>
        <Keystones checkIn={checkIn} onChange={change} />
      </div>
    </section>
  );
}

function SyncNote({ state }: { state: SyncState }) {
  const text = {
    idle: "",
    saving: "Saving…",
    saved: "Saved",
    waiting: "Saved on this device. It will sync when you're back online.",
  }[state];
  return (
    <p role="status" className={`text-right text-xs ${state === "waiting" ? "text-warning" : "text-muted"}`}>
      {text}
    </p>
  );
}

function FeelPicker({ feel, onPick }: { feel: number | null; onPick: (feel: number) => void }) {
  return (
    <div role="radiogroup" aria-labelledby="feel-label" className="flex flex-col gap-2">
      <p id="feel-label" className="text-sm">
        How do you feel?
      </p>
      <div className="flex gap-2">
        {FEELS.map((value) => {
          const checked = feel === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => {
                onPick(value);
              }}
              className={`min-h-11 flex-1 rounded-full border font-mono text-base tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text ${
                checked ? "border-protocol bg-protocol font-bold text-text" : "border-line text-muted hover:text-text"
              }`}
            >
              {value}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const STATUS_LOOK: Record<ReadinessStatus, { label: string; className: string }> = {
  push: { label: "Push", className: "border-cardio/40 bg-cardio/10 text-cardio" },
  "auto-regulate": { label: "Auto-regulate", className: "border-warning/40 bg-warning/10 text-warning" },
  rest: { label: "Rest", className: "border-bad/40 bg-bad/10 text-bad" },
};

function formatDelta(value: number | null, baseline: number | null): string | null {
  if (value === null || baseline === null) return null;
  const pct = Math.round(percentChange(value, baseline));
  return `${pct < 0 ? "−" : "+"}${Math.abs(pct)}% vs 30-day`;
}

function Readiness({ feel, recovery }: { feel: number | null; recovery: RecoveryBaseline }) {
  if (feel === null) {
    return (
      <div className="relative">
        <div aria-hidden="true" className="grid grid-cols-2 gap-3 lg:grid-cols-3 blur-sm select-none">
          <Tile label="7-day HRV">-- ms</Tile>
          <Tile label="Resting HR">-- bpm</Tile>
          <Tile label="Status" wide>
            ----
          </Tile>
        </div>
        <p className="absolute inset-0 flex items-center justify-center text-sm font-semibold">Tap how you feel first</p>
      </div>
    );
  }

  const readiness = readinessFor(feel, recovery);
  const look = STATUS_LOOK[readiness.status];
  const hrvDelta = formatDelta(recovery.hrv7dMs, recovery.hrvBaselineMs);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile label="7-day HRV" detail={hrvDelta}>
          {recovery.hrv7dMs === null ? <Missing /> : `${Math.round(recovery.hrv7dMs)} ms`}
        </Tile>
        <Tile label="Resting HR">{recovery.restingHrBpm === null ? <Missing /> : `${recovery.restingHrBpm} bpm`}</Tile>
        <Tile label="Status" wide>
          <span className={`rounded-md border px-2 py-0.5 font-sans text-sm font-bold whitespace-nowrap ${look.className}`}>{look.label}</span>
        </Tile>
      </div>
      <ul className="flex flex-col gap-1 text-xs text-muted">
        {readiness.reasons.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </div>
  );
}

function Missing() {
  return <span className="font-sans text-sm text-muted">Missing</span>;
}

function Tile({ label, detail, wide = false, children }: { label: string; detail?: string | null; wide?: boolean; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`flex flex-col gap-1 rounded-md border border-line bg-bg/40 p-3 ${wide ? "col-span-2 lg:col-span-1" : ""}`}
    >
      <span className="text-xs tracking-wide text-muted uppercase">{label}</span>
      <span className="font-mono text-base font-bold tabular-nums">{children}</span>
      {detail && <span className="font-mono text-xs text-muted tabular-nums">{detail}</span>}
    </div>
  );
}

function Keystones({ checkIn, onChange }: { checkIn: CheckIn; onChange: (patch: CheckInPatch) => void }) {
  return (
    <div className="flex flex-col gap-3 lg:col-span-5">
      <p className="text-sm">Keystones</p>
      <div className="grid grid-cols-2 gap-2">
        <Toggle label="Morning protocol" on={checkIn.morningProtocolDone === true} onToggle={(on) => { onChange({ morningProtocolDone: on }); }} />
        <Toggle label="Fuel target hit" on={checkIn.fuelTargetHit === true} onToggle={(on) => { onChange({ fuelTargetHit: on }); }} />
      </div>
      <DeepWorkCounter blocks={checkIn.deepWorkBlocks ?? 0} onChange={(deepWorkBlocks) => { onChange({ deepWorkBlocks }); }} />
      <WeightInput weightKg={checkIn.bodyweightKg} onSave={(bodyweightKg) => { onChange({ bodyweightKg }); }} />
    </div>
  );
}

function Toggle({ label, on, onToggle }: { label: string; on: boolean; onToggle: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        onToggle(!on);
      }}
      className={`min-h-11 rounded-md border px-3 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text ${
        on ? "border-protocol bg-protocol/15 font-semibold text-text" : "border-line text-muted hover:text-text"
      }`}
    >
      <span aria-hidden="true" className="mr-2 font-mono">
        {on ? "✓" : "○"}
      </span>
      {label}
    </button>
  );
}

function DeepWorkCounter({ blocks, onChange }: { blocks: number; onChange: (blocks: number) => void }) {
  const stepClass =
    "flex size-11 items-center justify-center rounded-md border border-line text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-text";
  return (
    <div role="group" aria-labelledby="deep-work-label" className="flex items-center justify-between gap-3">
      <span id="deep-work-label" className="text-sm">
        <span className="text-protocol">Deep work</span> blocks
      </span>
      <span className="flex items-center gap-2">
        <button type="button" aria-label="One less" className={stepClass} onClick={() => { onChange(Math.max(0, blocks - 1)); }}>
          <Minus aria-hidden="true" className="size-4" />
        </button>
        <span className="w-8 text-center font-mono text-base font-bold tabular-nums">{blocks}</span>
        <button type="button" aria-label="One more" className={stepClass} onClick={() => { onChange(blocks + 1); }}>
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </span>
    </div>
  );
}

function WeightInput({ weightKg, onSave }: { weightKg: number | null; onSave: (weightKg: number) => void }) {
  const [text, setText] = useState(weightKg === null ? "" : String(weightKg));
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (text.trim() === "") return;
    const value = Math.round(Number(text.replace(",", ".")) * 10) / 10;
    if (!Number.isFinite(value) || value < MIN_WEIGHT_KG || value > MAX_WEIGHT_KG) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setText(String(value));
    if (value !== weightKg) onSave(value);
  };

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center justify-between gap-3 text-sm">
        Body weight (kg)
        <input
          inputMode="decimal"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
          }}
          aria-invalid={invalid}
          className="min-h-11 w-24 rounded-md border border-line bg-bg px-3 text-right font-mono text-text tabular-nums focus-visible:outline-2 focus-visible:outline-text"
        />
      </label>
      {invalid && (
        <p role="alert" className="text-xs text-bad">
          Enter a weight between {MIN_WEIGHT_KG} and {MAX_WEIGHT_KG} kg.
        </p>
      )}
    </div>
  );
}
