import { z } from "zod";

export const liftTrackStatusSchema = z.object({
  connected: z.boolean(),
  linkedAtUtc: z.string().nullable(),
  syncedAtUtc: z.string().nullable(),
});
export type LiftTrackStatus = z.infer<typeof liftTrackStatusSchema>;

export const liftTrackSyncResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("synced"), newSessions: z.number(), scheduled: z.number() }),
  z.object({ status: z.literal("not-connected") }),
  z.object({ status: z.enum(["expired", "failed"]), detail: z.string() }),
]);
export type LiftTrackSyncResult = z.infer<typeof liftTrackSyncResultSchema>;
