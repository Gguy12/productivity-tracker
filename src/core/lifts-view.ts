import { z } from "zod";
import { liftSetSchema, MUSCLE_GROUPS, targetBandSchema } from "./lifts";

/** What the Lifts screen loads. Shared by the API and the screen so both agree on its shape. */
export const liftsViewSchema = z.object({
  today: z.string(),
  sets: z.array(liftSetSchema),
  bodyweights: z.array(
    z.object({ date: z.string(), bodyweightKg: z.number() }),
  ),
  muscleGroups: z.array(
    z.object({
      exerciseName: z.string(),
      muscleGroup: z.enum(MUSCLE_GROUPS).nullable(),
      guessed: z.boolean(),
    }),
  ),
  targets: z.record(z.enum(MUSCLE_GROUPS), targetBandSchema),
});
export type LiftsView = z.infer<typeof liftsViewSchema>;

export const importResultSchema = z.object({
  imported: z.number(),
  errorCount: z.number(),
  errors: z.array(z.object({ line: z.number(), message: z.string() })),
});
export type ImportResult = z.infer<typeof importResultSchema>;
