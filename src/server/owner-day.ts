import type { Context } from "hono";
import { isValidTimeZone, localDateKey, type DateKey } from "../core/dates";
import type { Bindings } from "./app";

export type AppContext = Context<{ Bindings: Bindings }>;

export const BAD_TIME_ZONE = {
  error: "Server setting OWNER_TIME_ZONE is not a valid time zone",
} as const;

/** The owner's calendar day at this instant, or null if the time zone setting is broken. */
export function ownerDay(c: AppContext, instant: Date): DateKey | null {
  const timeZone = c.env.OWNER_TIME_ZONE;
  return isValidTimeZone(timeZone) ? localDateKey(instant, timeZone) : null;
}
