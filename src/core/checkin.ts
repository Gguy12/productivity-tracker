import { z } from "zod";
import { recoveryBaselineSchema } from "./readiness";

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The daily check-in. null means not entered yet. */
export const checkInSchema = z.object({
  feel: z.number().int().min(1).max(5).nullable(),
  morningProtocolDone: z.boolean().nullable(),
  fuelTargetHit: z.boolean().nullable(),
  deepWorkBlocks: z.number().int().min(0).max(24).nullable(),
  bodyweightKg: z.number().min(20).max(300).nullable(),
});

/** A change to some fields of a check-in. Unknown fields are refused rather than dropped. */
export const checkInPatchSchema = checkInSchema.partial().strict();

export const checkInViewSchema = z.object({
  date: dateKeySchema,
  checkIn: checkInSchema,
  recovery: recoveryBaselineSchema,
});

export type CheckIn = z.infer<typeof checkInSchema>;
export type CheckInPatch = z.infer<typeof checkInPatchSchema>;
export type CheckInView = z.infer<typeof checkInViewSchema>;

export const EMPTY_CHECK_IN: CheckIn = {
  feel: null,
  morningProtocolDone: null,
  fuelTargetHit: null,
  deepWorkBlocks: null,
  bodyweightKg: null,
};

/** The check-in with the patch's fields applied; fields the patch leaves out stay as they were. */
export function applyPatch(checkIn: CheckIn, patch: CheckInPatch): CheckIn {
  return {
    feel: patch.feel === undefined ? checkIn.feel : patch.feel,
    morningProtocolDone:
      patch.morningProtocolDone === undefined
        ? checkIn.morningProtocolDone
        : patch.morningProtocolDone,
    fuelTargetHit:
      patch.fuelTargetHit === undefined
        ? checkIn.fuelTargetHit
        : patch.fuelTargetHit,
    deepWorkBlocks:
      patch.deepWorkBlocks === undefined
        ? checkIn.deepWorkBlocks
        : patch.deepWorkBlocks,
    bodyweightKg:
      patch.bodyweightKg === undefined
        ? checkIn.bodyweightKg
        : patch.bodyweightKg,
  };
}
