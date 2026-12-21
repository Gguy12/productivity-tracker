import { z } from "zod";
import { weekdayOf, type DateKey, type Weekday } from "./dates";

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

/**
 * When each reminder is due, in the owner's local time. Weigh in first thing; hear about a missed workout the next
 * morning while the week can still absorb it; Wrap-Up on Friday afternoon and Kickoff on Saturday evening, before the
 * Sunday the owner's week starts, matching when those screens offer the week.
 */
export const REMINDER_TIMES: Record<ReminderKind, { hour: number; weekday?: Weekday }> = {
  "weigh-in": { hour: 8 },
  "missed-workout": { hour: 9 },
  "week-end": { hour: 14, weekday: "friday" },
  "week-start": { hour: 20, weekday: "saturday" },
};

export type Reminder = { kind: ReminderKind; date: DateKey; title: string; body: string; url: string };

/** What the owner has done, as far as each reminder needs to know. */
export type ReminderState = {
  weighedInToday: boolean;
  /** Workouts scheduled yesterday with no session that day. */
  missedYesterday: string[];
  /** Whether the week that Kickoff would plan now is already locked. */
  nextWeekLocked: boolean;
  /** Whether this week's Wrap-Up is saved. */
  weekReviewed: boolean;
};

export type LocalNow = { date: DateKey; hour: number };

function isDue(kind: ReminderKind, now: LocalNow): boolean {
  const time = REMINDER_TIMES[kind];
  return now.hour >= time.hour && (time.weekday === undefined || weekdayOf(now.date) === time.weekday);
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
      return { ...base, title: `Missed ${what} yesterday`, body: "Move it to a free day this week, or do a shorter version.", url: "/#home" };
    }
    case "week-end":
      return state.weekReviewed ? null : { ...base, title: "Wrap-Up", body: "Ten minutes: what happened this week and one change for the next.", url: "/#wrapup" };
    case "week-start":
      return state.nextWeekLocked ? null : { ...base, title: "Kickoff", body: "Plan next week: how many workouts, and which day is the hardest.", url: "/#kickoff" };
  }
}

/** Reminders to send now: due, switched on, not already sent today, and still needed. */
export function dueReminders(now: LocalNow, settings: ReminderSettings, sentToday: ReminderKind[], state: ReminderState): Reminder[] {
  return REMINDER_KINDS.filter((kind) => settings[kind] && !sentToday.includes(kind) && isDue(kind, now)).flatMap((kind) => {
    const reminder = reminderFor(kind, now, state);
    return reminder === null ? [] : [reminder];
  });
}
