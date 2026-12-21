import { checkInPatchSchema, type CheckInPatch } from "../core/checkin";
import { createOutbox } from "./outbox";

// Check-in changes per day; a newer change to the same day is merged into the waiting one.
const outbox = createOutbox<CheckInPatch>(
  "checkin-outbox",
  checkInPatchSchema,
  (older, newer) => ({ ...older, ...newer }),
);

export const pendingPatches = outbox.pending;
export const queuePatch = outbox.queue;
export const flushOutbox = outbox.flush;
