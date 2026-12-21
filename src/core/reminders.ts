import { z } from "zod";
import { weekdayOf, type DateKey, type Weekday } from "./dates";
import { adviceText, type MoveAdvice } from "./move-advice";
import { inWindow } from "./places";
import { DEFAULT_SCHEDULE, type ReminderPlaces, type ReminderTimes } from "./schedule";

export const REMINDER_KINDS = ["weigh-in", "missed-workout", "week-start", "week-end"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export const reminderSettingsSchema = z.object({
  "weigh-in": z.boolean(),
  "missed-workout": z.boolean(),
  "week-start": z.boolean(),
  "week-end": z.boolean(),
});
export type ReminderSettings = z.infer<typeof reminderSettingsSchema>;
export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = { "weigh-in": true, "missed-workout": true, "week-start": true, "week-end": true };

export type Reminder = { kind: ReminderKind; date: DateKey; title: string; body: string; url: string };

/** What the owner has done, as far as each reminder needs to know. */
export type ReminderState = {
  weighedInToday: boolean;
  /** Workouts scheduled yesterday with no session that day. */
  missedYesterday: string[];
  /** Where to move the most important of them, if any. */
  moveAdvice: MoveAdvice | null;
  /** Whether the week that Kickoff would plan now is already locked. */
  nextWeekLocked: boolean;
  /** Whether this week's Wrap-Up is saved. */
  weekReviewed: boolean;
};

export type LocalNow = { date: DateKey; hour: number };

/** What sets reminders off: the hour, or arriving at the place of a reminder that has one. */
export type Trigger = { places: ReminderPlaces; arrivedFor: ReminderKind | null };
const BY_HOUR: Trigger = { places: {}, arrivedFor: null };

function isDue(kind: ReminderKind, now: LocalNow, times: ReminderTimes, trigger: Trigger): boolean {
  const time: { hour: number; weekday?: Weekday } = times[kind];
  const onDay = time.weekday === undefined || weekdayOf(now.date) === time.weekday;
  // A reminder with a place ignores the hour and waits for the owner to get there.
  const place = trigger.places[kind];
  if (place !== undefined) return onDay && trigger.arrivedFor === kind && inWindow(now.hour, place);
  return onDay && now.hour >= time.hour;
}

function reminderFor(kind: ReminderKind, now: LocalNow, state: ReminderState): Reminder | null {
  const base = { kind, date: now.date };
  switch (kind) {
    case "weigh-in":
      return state.weighedInToday ? null : { ...base, title: "Weigh in", body: "Step on the scale before breakfast and log it.", url: "/#checkin" };
    case "missed-workout": {
      const [first, ...rest] = state.missedYesterday;
      if (first === undefined) return null;
      const what = rest.length === 0 ? first : `${first} and ${rest.length} more`;
      const body = state.moveAdvice === null ? "Move it to a free day this week, or do a shorter version." : adviceText(state.moveAdvice, now.date);
      return { ...base, title: `Missed ${what} yesterday`, body, url: "/#home" };
    }
    case "week-end":
      return state.weekReviewed ? null : { ...base, title: "Wrap-Up", body: "Ten minutes: what happened this week and one change for the next.", url: "/#wrapup" };
    case "week-start":
      return state.nextWeekLocked ? null : { ...base, title: "Kickoff", body: "Plan next week: how many workouts, and which day is the hardest.", url: "/#kickoff" };
  }
}

/** Reminders to send now: due, switched on, not already sent today, and still needed. */
export function dueReminders(
  now: LocalNow,
  settings: ReminderSettings,
  sentToday: ReminderKind[],
  state: ReminderState,
  times: ReminderTimes = DEFAULT_SCHEDULE.reminderTimes,
  trigger: Trigger = BY_HOUR,
): Reminder[] {
  return REMINDER_KINDS.filter((kind) => settings[kind] && !sentToday.includes(kind) && isDue(kind, now, times, trigger)).flatMap((kind) => {
    const reminder = reminderFor(kind, now, state);
    return reminder === null ? [] : [reminder];
  });
}
