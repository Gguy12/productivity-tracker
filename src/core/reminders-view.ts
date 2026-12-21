import { z } from "zod";
import { REMINDER_KINDS, reminderSettingsSchema } from "./reminders";

// Push endpoints are https addresses of a push service; anything else is refused.
export const subscriptionSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000) });

/** The VAPID public key is null until the server has its keys. */
export const remindersViewSchema = z.object({ publicKey: z.string().nullable(), settings: reminderSettingsSchema });
export type RemindersView = z.infer<typeof remindersViewSchema>;

export const sentRemindersSchema = z.array(
  z.object({ kind: z.enum(REMINDER_KINDS), date: z.string(), title: z.string(), body: z.string(), url: z.string(), sentAtUtc: z.iso.datetime() }),
);
