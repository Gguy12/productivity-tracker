import { z } from "zod";
import { cardioSessionSchema } from "./heart";
import { liftSetSchema, MUSCLE_GROUPS } from "./lifts";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What Home loads: raw readings for the trend window, worked out on the screen with core/signals. */
export const homeViewSchema = z.object({
  today: dateKey,
  sets: z.array(liftSetSchema),
  sessions: z.array(cardioSessionSchema),
  days: z.array(
    z.object({ date: dateKey, bodyweightKg: z.number().nullable(), hrvMs: z.number().nullable(), restingHrBpm: z.number().nullable() }),
  ),
  scheduled: z.array(z.object({ date: dateKey, workoutName: z.string() })),
  goals: z.array(z.object({ weekStart: dateKey, goal: z.number().int().min(0) })),
  muscleGroups: z.record(z.string(), z.enum(MUSCLE_GROUPS)),
});
export type HomeView = z.infer<typeof homeViewSchema>;
