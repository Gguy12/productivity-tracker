import { z } from "zod";
import { cardioSessionSchema } from "./heart";
import { liftSetSchema, MUSCLE_GROUPS } from "./lifts";
import { weekPlanSchema } from "./week";

export const dayLogSchema = z.object({
  date: z.string(),
  morningProtocolDone: z.boolean().nullable(),
  fuelTargetHit: z.boolean().nullable(),
  deepWorkBlocks: z.number().nullable(),
  bodyweightKg: z.number().nullable(),
  hrvMs: z.number().nullable(),
});

/** What the Overview cards load: raw days, sets and sessions for the last 90 days, worked out on the screen with core. */
export const overviewViewSchema = z.object({
  today: z.string(),
  days: z.array(dayLogSchema),
  sets: z.array(liftSetSchema),
  sessions: z.array(cardioSessionSchema),
  muscleGroups: z.record(z.string(), z.enum(MUSCLE_GROUPS)),
  plan: weekPlanSchema.nullable(),
});
export type OverviewView = z.infer<typeof overviewViewSchema>;
