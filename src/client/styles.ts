// Shared class lists, so the same control looks the same on every screen.
const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text";

export const PRIMARY_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-md bg-protocol px-6 font-semibold text-on-color ${FOCUS}`;
export const SECONDARY_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-md border border-line px-6 font-semibold text-text disabled:opacity-40 ${FOCUS}`;
export const DANGER_BUTTON = `inline-flex min-h-11 items-center justify-center rounded-md bg-bad px-6 font-semibold text-on-color disabled:opacity-40 ${FOCUS}`;
export const CARD =
  "flex flex-col gap-3 rounded-md border border-line bg-surface p-5";
