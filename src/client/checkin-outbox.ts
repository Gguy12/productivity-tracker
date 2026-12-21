import { z } from "zod";
import { checkInPatchSchema, type CheckInPatch } from "../core/checkin";

// Check-in changes wait here until the server confirms them, so a tap on a train without signal isn't lost.
const STORAGE_KEY = "checkin-outbox";
const outboxSchema = z.record(z.string(), checkInPatchSchema);

type Outbox = Record<string, CheckInPatch>;

export function pendingPatches(): Outbox {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) return {};
  try {
    return outboxSchema.parse(JSON.parse(stored));
  } catch (error) {
    console.error("Dropping unreadable check-in outbox", error);
    localStorage.removeItem(STORAGE_KEY);
    return {};
  }
}

function store(outbox: Outbox) {
  if (Object.keys(outbox).length === 0) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(outbox));
}

export function queuePatch(date: string, patch: CheckInPatch) {
  const outbox = pendingPatches();
  store({ ...outbox, [date]: { ...outbox[date], ...patch } });
}

/** Sends every waiting change. Returns true when nothing is left waiting. */
export async function flushOutbox(send: (date: string, patch: CheckInPatch) => Promise<void>): Promise<boolean> {
  let allSent = true;
  for (const [date, patch] of Object.entries(pendingPatches())) {
    try {
      await send(date, patch);
    } catch (error) {
      console.warn("Check-in not sent yet; it stays on this device", error);
      allSent = false;
      continue;
    }
    // Remove only what was sent; a newer change made meanwhile stays queued.
    const latest = pendingPatches();
    if (JSON.stringify(latest[date]) === JSON.stringify(patch)) {
      store(Object.fromEntries(Object.entries(latest).filter(([pendingDate]) => pendingDate !== date)));
    }
  }
  return allSent && Object.keys(pendingPatches()).length === 0;
}
