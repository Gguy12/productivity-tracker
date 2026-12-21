import { z } from "zod";
import { localDateKey, type DateKey } from "../../core/dates";
import type { LiftSet } from "../../core/lifts";
import type { PlannedExercise } from "../../core/week-board";

// The only place that knows the shape of LiftTrack's MCP tool answers. Shapes checked against a live account on
// 2026-12-21. Anything that doesn't match throws, so a changed format is reported instead of guessed.

export type WeightUnit = "kg" | "lb";
const KG_PER_LB = 0.45359237;

export type LiftSession = { activityId: string; workoutName: string; startedAtUtc: string; durationMin: number | null };
export type LiftTarget = { date: DateKey; workoutName: string; exerciseName: string; setNumber: number; weightKg: number | null; reps: number | null };
export type ScheduledWorkout = { date: DateKey; workoutName: string };

const maybeNumber = z.number().nullish().transform((v) => v ?? null);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const instant = z.iso.datetime();

const activityListSchema = z.object({
  activities: z.array(
    z.object({ activity_id: z.string(), kind: z.string(), name: z.string(), started_at: instant, minutes: maybeNumber }),
  ),
});

const setSchema = z.object({ set_type: z.string(), reps: maybeNumber, weight: maybeNumber });
const sessionSchema = z.object({
  activity_id: z.string(),
  kind: z.literal("strength"),
  name: z.string(),
  started_at: instant,
  minutes: maybeNumber,
  exercises: z.array(z.object({ name: z.string().min(1), sets: z.array(setSchema), target_sets: z.array(setSchema).default([]) })),
});

const scheduleSchema = z.object({
  // workout_ids runs beside workout_names; runs and trainer days have none.
  scheduled: z.array(z.object({ date: dateKey, workout_names: z.array(z.string()), workout_ids: z.array(z.string()).default([]) })),
});

// Only the parts shown on the Plan tab. Other fields (rest, supersets, % of max) are left alone, so a new one can't break the pull.
const templateSchema = z.object({
  workouts: z.array(
    z.object({
      name: z.string(),
      exercises: z.array(z.object({ name: z.string().min(1), working_sets: z.array(z.object({ reps: maybeNumber, weight: maybeNumber })).default([]) })),
    }),
  ),
});

const weekStatusSchema = z.object({
  week: z.object({ start: dateKey }),
  workouts: z.object({ goal: z.number().int().min(0) }),
});

const settingsSchema = z.object({ units: z.enum(["KILOGRAM", "POUND"]) });

export function readWeightUnit(answer: unknown): WeightUnit {
  return settingsSchema.parse(answer).units === "POUND" ? "lb" : "kg";
}

/** Finished strength sessions. Runs and rides come from Garmin, so they are left out here. */
export function readActivityList(answer: unknown): LiftSession[] {
  return activityListSchema
    .parse(answer)
    .activities.filter((a) => a.kind === "strength")
    .map((a) => ({ activityId: a.activity_id, workoutName: a.name, startedAtUtc: a.started_at, durationMin: a.minutes }));
}

/** One session's sets as done and as the program planned them, dated by the owner's local day. */
export function readSession(answer: unknown, timeZone: string, unit: WeightUnit) {
  const session = sessionSchema.parse(answer);
  const date = localDateKey(new Date(session.started_at), timeZone);
  const toKg = (weight: number | null) => (weight === null ? null : unit === "lb" ? weight * KG_PER_LB : weight);
  const sets: LiftSet[] = session.exercises.flatMap((exercise) =>
    exercise.sets.map((set, i) => ({
      date,
      workoutName: session.name,
      exerciseName: exercise.name,
      setNumber: i + 1,
      setType: set.set_type === "WARMUP" ? "WARMUP" : "WORKING",
      weightKg: toKg(set.weight),
      reps: set.reps,
      // LiftTrack's strength sessions carry no effort score.
      rpe: null,
    })),
  );
  const targets: LiftTarget[] = session.exercises.flatMap((exercise) =>
    exercise.target_sets
      .filter((set) => set.set_type !== "WARMUP")
      .map((set, i) => ({ date, workoutName: session.name, exerciseName: exercise.name, setNumber: i + 1, weightKg: toKg(set.weight), reps: set.reps })),
  );
  return { date, sets, targets };
}

/** Workouts LiftTrack has planned from today on, one entry per workout and day. */
export function readSchedule(answer: unknown): ScheduledWorkout[] {
  return scheduleSchema.parse(answer).scheduled.flatMap((entry) => entry.workout_names.map((workoutName) => ({ date: entry.date, workoutName })));
}

/** Each saved workout behind the schedule, once, so its exercises can be fetched. */
export function readScheduledTemplates(answer: unknown): { workoutId: string; workoutName: string }[] {
  const seen = new Map<string, string>();
  for (const entry of scheduleSchema.parse(answer).scheduled) {
    entry.workout_ids.forEach((id, i) => {
      const name = entry.workout_names[i];
      if (name !== undefined) seen.set(id, name);
    });
  }
  return [...seen].map(([workoutId, workoutName]) => ({ workoutId, workoutName }));
}

/** A saved workout's planned exercises and working sets, or null when LiftTrack no longer has it. */
export function readWorkoutTemplate(answer: unknown, unit: WeightUnit): { workoutName: string; exercises: PlannedExercise[] } | null {
  const workout = templateSchema.parse(answer).workouts[0];
  if (!workout) return null;
  return {
    workoutName: workout.name,
    exercises: workout.exercises.map((exercise) => ({
      name: exercise.name,
      sets: exercise.working_sets.map((set) => ({
        // A planned 0 means no rep target was set, not a set of nothing.
        reps: set.reps === 0 ? null : set.reps,
        weightKg: set.weight === null ? null : unit === "lb" ? Math.round(set.weight * KG_PER_LB * 10) / 10 : set.weight,
      })),
    })),
  };
}

export function readWeekGoal(answer: unknown): { weekStart: DateKey; goal: number } {
  const status = weekStatusSchema.parse(answer);
  return { weekStart: status.week.start, goal: status.workouts.goal };
}
