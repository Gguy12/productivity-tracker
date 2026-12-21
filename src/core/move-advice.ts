import { addDays, weekdayOf, weekStartOf, type DateKey } from "./dates";
import type { WorkoutKind } from "./calendar";
import type { ScheduledWorkout } from "./signals";

/**
 * The owner's order of what to protect when a missed workout has to move: 2 rest days first, then push and pull, then
 * upper, then lower and legs, then cardio. A lower number is more important.
 */
const IMPORTANCE = { "push-pull": 1, upper: 2, other: 2, lower: 3, cardio: 4 } as const;
export type WorkoutGroup = keyof typeof IMPORTANCE;
export const MIN_REST_DAYS = 2;

// Most specific first: "Upper push" is a push day.
const GROUP_PATTERNS: [WorkoutGroup, RegExp][] = [
  ["push-pull", /\b(push|pull)\b/i],
  ["upper", /\bupper\b/i],
  ["lower", /\b(lower|legs?)\b/i],
  ["cardio", /\b(cardio|run|running|swim|bike|cycling|row|zone ?2)\b/i],
];

export function workoutGroup(workoutName: string): WorkoutGroup {
  return GROUP_PATTERNS.find(([, pattern]) => pattern.test(workoutName))?.[0] ?? "other";
}

/** How long a workout's calendar slot is: cardio days are shorter than lifting days. */
export function workoutKind(workoutName: string): WorkoutKind {
  return workoutGroup(workoutName) === "cardio" ? "cardio" : "lift";
}

export type MoveAdvice =
  | { kind: "move"; workoutName: string; to: DateKey }
  | { kind: "swap"; workoutName: string; to: DateKey; replaces: string }
  | { kind: "skip"; workoutName: string };

export type WeekSoFar = {
  today: DateKey;
  /** Planned workouts; only this week's are used. */
  scheduled: ScheduledWorkout[];
  /** Days with a workout done (lifting or cardio). */
  doneDates: DateKey[];
};

/** Where to move a missed workout this week, keeping 2 rest days and giving up only less important workouts. */
export function moveAdvice(missed: ScheduledWorkout, week: WeekSoFar): MoveAdvice {
  const weekStart = weekStartOf(week.today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // A past day counts only if something was done; a missed day was a rest day in the end.
  const busy = new Set(days.filter((d) => week.doneDates.includes(d) || (d >= week.today && week.scheduled.some((s) => s.date === d))));
  const restDays = days.length - busy.size;
  const ahead = days.filter((d) => d >= week.today);

  const freeDay = ahead.find((d) => !busy.has(d));
  if (freeDay !== undefined && restDays - 1 >= MIN_REST_DAYS) return { kind: "move", workoutName: missed.workoutName, to: freeDay };

  const missedImportance = IMPORTANCE[workoutGroup(missed.workoutName)];
  const giveUp = week.scheduled
    .filter((s) => ahead.includes(s.date) && !week.doneDates.includes(s.date))
    .filter((s) => IMPORTANCE[workoutGroup(s.workoutName)] > missedImportance)
    // Least important first, then the earliest.
    .sort((a, b) => IMPORTANCE[workoutGroup(b.workoutName)] - IMPORTANCE[workoutGroup(a.workoutName)] || a.date.localeCompare(b.date))[0];
  if (giveUp !== undefined) return { kind: "swap", workoutName: missed.workoutName, to: giveUp.date, replaces: giveUp.workoutName };
  return { kind: "skip", workoutName: missed.workoutName };
}

/** Advice for the most important of several missed workouts, or null when none was missed. */
export function adviceForMost(missed: ScheduledWorkout[], week: WeekSoFar): MoveAdvice | null {
  const first = [...missed].sort((a, b) => IMPORTANCE[workoutGroup(a.workoutName)] - IMPORTANCE[workoutGroup(b.workoutName)])[0];
  return first === undefined ? null : moveAdvice(first, week);
}

const dayName = (date: DateKey) => {
  const day = weekdayOf(date);
  return day.charAt(0).toUpperCase() + day.slice(1);
};

/** The advice in one sentence, for the notification and Home. */
export function adviceText(advice: MoveAdvice, today: DateKey): string {
  const when = (date: DateKey) => (date === today ? "today" : dayName(date));
  switch (advice.kind) {
    case "move":
      return `Move it to ${when(advice.to)}: you still keep ${MIN_REST_DAYS} rest days.`;
    case "swap":
      return `Do it ${when(advice.to)} instead of ${advice.replaces}, so you keep ${MIN_REST_DAYS} rest days.`;
    case "skip":
      return `No room this week without losing a rest day. Pick it up next week.`;
  }
}
