import { z } from "zod";

export const exerciseSchema = z.object({
  name: z.string().min(1),
  sets: z.number().int().positive(),
  reps: z.number().int().positive(),
  weightKg: z.number().nonnegative().nullable(),
});

export const workoutSchema = z.object({
  name: z.string().min(1),
  exercises: z.array(exerciseSchema),
});

export const recoverySchema = z.object({
  sleepDurationSec: z.number().int().nonnegative().nullable(),
  restingHeartRateBpm: z.number().int().positive().nullable(),
});

/** What the Today screen shows. Shared by the API and the screen so both agree on its shape. */
export const todayViewSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workout: workoutSchema.nullable(),
  recovery: recoverySchema.nullable(),
  syncedAt: z.iso.datetime(),
});

export type Exercise = z.infer<typeof exerciseSchema>;
export type Workout = z.infer<typeof workoutSchema>;
export type Recovery = z.infer<typeof recoverySchema>;
export type TodayView = z.infer<typeof todayViewSchema>;
