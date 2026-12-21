import { z } from "zod";
import { median } from "./lifts";
import type { ScheduledWorkout } from "./signals";
import { MISS_REASONS, type Miss, type MissReason } from "./week";

export const MISS_REASON_LABELS: Record<MissReason, string> = {
  work: "Work or study",
  tired: "Too tired",
  "sore-or-sick": "Sore or sick",
  travel: "Travel or duty",
  schedule: "Ran out of time",
  motivation: "Didn't feel like it",
  other: "Other",
};

/** A first idea for "one change", by the reason behind the misses. The owner can always write their own. */
export const CHANGE_IDEAS: Record<MissReason, string> = {
  work: "Book the workouts in my calendar on Sunday, around work",
  tired: "Train before work on the hardest days, or do the short version",
  "sore-or-sick": "Swap the missed session for an easy one instead of skipping it",
  travel: "Plan a 30-minute hotel or body-weight workout for travel days",
  schedule: "Pick a fixed training time and keep the bag packed the night before",
  motivation: "Start with just the first exercise; decide after that",
  other: "Plan the hardest day's backup in advance",
};

export type WorkoutSuggestion = { workouts: number; why: string };
const RECENT_WEEKS = 4;
const MIN_RECENT_WEEKS = 2;

/**
 * A number of lifting sessions you are likely to hit: one more than your usual recent week, never above the goal.
 * Building back one session at a time beats planning the full goal and missing it again.
 */
export function suggestWorkouts(doneByWeek: (number | null)[], goal: number | null): WorkoutSuggestion | null {
  const recent = doneByWeek.slice(-RECENT_WEEKS).filter((n): n is number => n !== null);
  const usual = median(recent);
  if (usual === null || recent.length < MIN_RECENT_WEEKS) return null;
  const stepUp = Math.max(1, Math.round(usual) + 1);
  const workouts = goal === null ? stepUp : Math.min(goal, stepUp);
  const lastWeeks = `Last ${recent.length} weeks: ${recent.join(", ")}`;
  if (goal !== null && workouts === goal) return { workouts, why: `${lastWeeks}. You're at your goal of ${goal}; keep it.` };
  return { workouts, why: `${lastWeeks}. Aim one above your usual${goal === null ? "" : `, building back to ${goal}`}.` };
}

export type ReasonCount = { reason: MissReason; count: number };

/** Every reason given, most common first. */
export function reasonCounts(misses: Miss[]): ReasonCount[] {
  return MISS_REASONS.map((reason) => ({ reason, count: misses.filter((m) => m.reason === reason).length }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Reasons given for 2 or more misses, most common first: the pattern to plan around. */
export function recurringReasons(misses: Miss[]): ReasonCount[] {
  return reasonCounts(misses).filter((r) => r.count >= 2);
}

/** The week's misses: answers already given are kept, and each newly missed workout is added unanswered. */
export function withMissed(misses: Miss[], missed: ScheduledWorkout[]): Miss[] {
  const known = (w: ScheduledWorkout) => misses.some((m) => m.date === w.date && m.workoutName === w.workoutName);
  const added = missed.filter((w) => !known(w)).map((w) => ({ date: w.date, workoutName: w.workoutName, reason: null, note: "" }));
  return [...misses, ...added].sort((a, b) => a.date.localeCompare(b.date));
}

const scheduledSchema = z.object({ date: z.string(), workoutName: z.string() });
export const weekTrainingSchema = z.object({
  weekStart: z.string(),
  done: z.number().int().min(0),
  liftSessions: z.number().int().min(0),
  goal: z.number().int().min(0).nullable(),
  missed: z.array(scheduledSchema),
});

/** What Week start shows from the numbers: last week, a realistic target and the misses that keep coming back. */
export const planCoachSchema = z.object({
  lastWeek: weekTrainingSchema,
  suggestion: z.object({ workouts: z.number().int().min(0), why: z.string() }).nullable(),
  recurring: z.array(z.object({ reason: z.enum(MISS_REASONS), count: z.number().int() })),
});
export type PlanCoach = z.infer<typeof planCoachSchema>;
