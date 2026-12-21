import { z } from "zod";
import { addDays, weekStartOf, type DateKey } from "./dates";

const MINUTE_MS = 60_000;
// Workouts go between 06:00 and 21:00 local time, on the half hour, with 15 minutes kept free around meetings.
const DAY_START_MIN = 6 * 60;
const DAY_END_MIN = 21 * 60;
const STEP_MIN = 30;
const BUFFER_MIN = 15;
const DURATION_MIN = { lift: 75, cardio: 45 } as const;
const TITLES = { lift: "Lift", cardio: "Cardio" } as const;

export type WorkoutKind = keyof typeof DURATION_MIN;

export const busyBlockSchema = z.object({ startUtc: z.string(), endUtc: z.string() });
export type BusyBlock = z.infer<typeof busyBlockSchema>;

export const suggestionSchema = z.object({
  kind: z.enum(["lift", "cardio"]),
  title: z.string(),
  date: z.string(),
  startUtc: z.iso.datetime(),
  endUtc: z.iso.datetime(),
});
export type Suggestion = z.infer<typeof suggestionSchema>;

export type ScheduleInput = {
  now: Date;
  today: DateKey;
  timeZone: string;
  targets: { liftingSessions: number; cardioSessions: number };
  liftDates: DateKey[];
  cardioDates: DateKey[];
  busy: BusyBlock[];
};

function offsetMs(instant: Date, timeZone: string): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(instant)
      .map((p) => [p.type, Number(p.value)]),
  );
  const asUtc = Date.UTC(parts.year ?? 0, (parts.month ?? 1) - 1, parts.day ?? 1, parts.hour ?? 0, parts.minute ?? 0, parts.second ?? 0);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The UTC instant of a local wall-clock time. Checked twice so a daylight-saving change between guess and answer is caught. */
export function zonedTimeToUtc(date: DateKey, minuteOfDay: number, timeZone: string): Date {
  const wall = Date.parse(`${date}T00:00:00Z`) + minuteOfDay * MINUTE_MS;
  const first = wall - offsetMs(new Date(wall), timeZone);
  return new Date(wall - offsetMs(new Date(first), timeZone));
}

function overlapsBusy(startMs: number, endMs: number, busy: BusyBlock[]): boolean {
  const pad = BUFFER_MIN * MINUTE_MS;
  return busy.some((b) => startMs < Date.parse(b.endUtc) + pad && endMs > Date.parse(b.startUtc) - pad);
}

/** The first free slot for a workout on a day, from now on, between 06:00 and 21:00 local time. Null when the day is full. */
export function freeSlot(
  date: DateKey,
  kind: WorkoutKind,
  title: string,
  input: Pick<ScheduleInput, "now" | "timeZone" | "busy">,
  taken: BusyBlock[] = [],
): Suggestion | null {
  const lengthMs = DURATION_MIN[kind] * MINUTE_MS;
  for (let minute = DAY_START_MIN; minute + DURATION_MIN[kind] <= DAY_END_MIN; minute += STEP_MIN) {
    const start = zonedTimeToUtc(date, minute, input.timeZone);
    const startMs = start.getTime();
    if (startMs < input.now.getTime()) continue;
    if (overlapsBusy(startMs, startMs + lengthMs, [...input.busy, ...taken])) continue;
    return { kind, title, date, startUtc: start.toISOString(), endUtc: new Date(startMs + lengthMs).toISOString() };
  }
  return null;
}

/** A workout at the owner's chosen local time (minutes after midnight), even if something else is on then. */
export function slotAt(date: DateKey, kind: WorkoutKind, title: string, minuteOfDay: number, timeZone: string): Suggestion {
  const start = zonedTimeToUtc(date, minuteOfDay, timeZone);
  return { kind, title, date, startUtc: start.toISOString(), endUtc: new Date(start.getTime() + DURATION_MIN[kind] * MINUTE_MS).toISOString() };
}

/** The owner's usual time for this workout when one is set, otherwise the first free slot that day. */
export function workoutSlot(
  date: DateKey,
  kind: WorkoutKind,
  title: string,
  usualMinute: number | undefined,
  input: Pick<ScheduleInput, "now" | "timeZone" | "busy">,
  taken: BusyBlock[] = [],
): Suggestion | null {
  return usualMinute === undefined ? freeSlot(date, kind, title, input, taken) : slotAt(date, kind, title, usualMinute, input.timeZone);
}

/** The events a slot really overlaps, so a chosen time that clashes is named instead of silently moved. */
export function clashingEvents<T extends BusyBlock>(slot: BusyBlock, events: T[]): T[] {
  const start = Date.parse(slot.startUtc);
  const end = Date.parse(slot.endUtc);
  return events.filter((e) => start < Date.parse(e.endUtc) && end > Date.parse(e.startUtc));
}

/**
 * Workouts for the rest of this week (to Saturday) that fill what is left of the targets: lifts never on back-to-back
 * days, cardio on days without a lift where possible. Only suggestions: nothing is added without the owner's yes.
 */
export function suggestWorkouts(input: ScheduleInput): Suggestion[] {
  const weekEnd = addDays(weekStartOf(input.today), 6);
  const days: DateKey[] = [];
  for (let day = input.today; day <= weekEnd; day = addDays(day, 1)) days.push(day);
  const thisWeek = (dates: DateKey[]) => dates.filter((d) => d >= weekStartOf(input.today) && d <= weekEnd);

  const liftDays = new Set(thisWeek(input.liftDates));
  const cardioDays = new Set(thisWeek(input.cardioDates));
  let liftsLeft = Math.max(0, input.targets.liftingSessions - liftDays.size);
  let cardioLeft = Math.max(0, input.targets.cardioSessions - cardioDays.size);
  const suggestions: Suggestion[] = [];

  for (const date of days) {
    if (liftsLeft === 0) break;
    if (liftDays.has(date) || liftDays.has(addDays(date, -1)) || liftDays.has(addDays(date, 1))) continue;
    const slot = freeSlot(date, "lift", TITLES.lift, input, suggestions);
    if (!slot) continue;
    suggestions.push(slot);
    liftDays.add(date);
    liftsLeft -= 1;
  }
  // Days without a lift first, then any day, so cardio still fits in a busy week.
  const cardioOrder = [...days.filter((d) => !liftDays.has(d)), ...days.filter((d) => liftDays.has(d))];
  for (const date of cardioOrder) {
    if (cardioLeft === 0) break;
    if (cardioDays.has(date)) continue;
    const slot = freeSlot(date, "cardio", TITLES.cardio, input, suggestions);
    if (!slot) continue;
    suggestions.push(slot);
    cardioDays.add(date);
    cardioLeft -= 1;
  }
  return suggestions.sort((a, b) => a.startUtc.localeCompare(b.startUtc));
}

/** "Tue, Dec 22, 07:00–08:15" in the owner's time zone, so a confirmation names the exact change. */
export function describeSlot(suggestion: Pick<Suggestion, "startUtc" | "endUtc">, timeZone: string): string {
  const day = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", month: "short", day: "numeric" }).format(new Date(suggestion.startUtc));
  const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return `${day}, ${time(suggestion.startUtc)}–${time(suggestion.endUtc)}`;
}

