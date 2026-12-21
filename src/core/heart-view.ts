import { z } from "zod";
import { cardioSessionSchema } from "./heart";

/** What the Heart screen loads. Shared by the API and the screen so both agree on its shape. */
export const heartViewSchema = z.object({
  today: z.string(),
  sessions: z.array(cardioSessionSchema),
  recovery: z.array(
    z.object({
      date: z.string(),
      hrvMs: z.number().nullable(),
      restingHrBpm: z.number().nullable(),
    }),
  ),
  liftDates: z.array(z.string()),
  garminSyncedAtUtc: z.string().nullable(),
});
export type HeartView = z.infer<typeof heartViewSchema>;

export const garminSyncResultSchema = z.object({
  days: z.number(),
  sessions: z.number(),
  otherSports: z.number(),
  skipped: z.array(z.object({ kind: z.string(), reason: z.string() })),
});
export type GarminSyncResult = z.infer<typeof garminSyncResultSchema>;

/** When each source last sent data, for the sidebar. */
export const syncStatusSchema = z.object({
  garminSyncedAtUtc: z.string().nullable(),
  liftsImportedAtUtc: z.string().nullable(),
});
export type SyncStatus = z.infer<typeof syncStatusSchema>;
