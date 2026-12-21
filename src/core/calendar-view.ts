import { z } from "zod";
import { busyBlockSchema, suggestionSchema } from "./calendar";

/** What the calendar card loads. Shared by the API and the screen so both agree on its shape. */
export const calendarWeekSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("not-connected") }),
  z.object({ status: z.literal("expired") }),
  z.object({ status: z.literal("failed") }),
  z.object({
    status: z.literal("connected"),
    timeZone: z.string(),
    events: z.array(busyBlockSchema.extend({ title: z.string() })),
    unreadableEvents: z.number(),
    suggestions: z.array(suggestionSchema),
    targetsFromPlan: z.boolean(),
  }),
]);
export type CalendarWeek = z.infer<typeof calendarWeekSchema>;

export const createdEventSchema = z.object({
  id: z.string(),
  link: z.string().nullable(),
});
