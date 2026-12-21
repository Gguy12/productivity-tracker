import { z } from "zod";
import { WEEKDAYS } from "./dates";
import { placeSchema } from "./places";

// The gaps the owner can pick between automatic updates. Each divides a day, so updates land on the same hours daily.
export const UPDATE_GAPS_HOURS = [1, 2, 3, 6, 12, 24] as const;
const gapSchema = z.union(UPDATE_GAPS_HOURS.map((hours) => z.literal(hours)));
const hourSchema = z.number().int().min(0).max(23);
const dailySchema = z.object({ hour: hourSchema }).strict();
const weeklySchema = z.object({ hour: hourSchema, weekday: z.enum(WEEKDAYS) });

/** When things update and when each reminder comes, in the owner's local time. */
export const scheduleSchema = z.object({
  liftTrackEveryHours: gapSchema,
  garminEveryHours: gapSchema,
  reminderTimes: z.object({
    "weigh-in": dailySchema,
    "missed-workout": dailySchema,
    "week-end": weeklySchema,
    "week-start": weeklySchema,
  }),
  // A reminder with a place comes on arriving within 1 km of it instead of at its hour (weekly ones keep their day).
  reminderPlaces: z
    .object({
      "weigh-in": placeSchema.optional(),
      "missed-workout": placeSchema.optional(),
      "week-end": placeSchema.optional(),
      "week-start": placeSchema.optional(),
    })
    .default({}),
  // Put LiftTrack's scheduled workouts in Google Calendar without asking each time. Turning it on is the owner's yes.
  calendarAutoAdd: z.boolean().default(false),
  // The owner's usual start time per LiftTrack workout, in minutes after local midnight. Unset means first free time.
  workoutTimes: z.record(z.string().min(1).max(100), z.number().int().min(0).max(1439)).default({}),
});
export type Schedule = z.infer<typeof scheduleSchema>;
export type ReminderTimes = Schedule["reminderTimes"];
export type ReminderPlaces = Schedule["reminderPlaces"];

/**
 * Weigh in first thing; hear about a missed workout the next morning while the week can still absorb it; Wrap-Up on
 * Friday afternoon and Kickoff on Saturday evening, before the Sunday the owner's week starts.
 */
export const DEFAULT_SCHEDULE: Schedule = {
  liftTrackEveryHours: 3,
  garminEveryHours: 2,
  reminderTimes: {
    "weigh-in": { hour: 8 },
    "missed-workout": { hour: 9 },
    "week-end": { hour: 14, weekday: "friday" },
    "week-start": { hour: 20, weekday: "saturday" },
  },
  reminderPlaces: {},
  calendarAutoAdd: false,
  workoutTimes: {},
};

// A clock a few minutes off, or a job that starts late, shouldn't skip a whole gap.
const SLACK_MS = 10 * 60_000;
// Opening the app pulls fresh data unless it was pulled this recently.
const REFRESH_AFTER_MS = 15 * 60_000;
const HOUR_MS = 3_600_000;

/** Whether the hourly job pulls LiftTrack this hour: on local hours that divide by the gap (0, 3, 6… for 3). */
export function liftTrackDue(localHour: number, everyHours: number): boolean {
  return localHour % everyHours === 0;
}

/** Whether the Garmin job on the owner's PC, woken every hour, should sync now. */
export function garminSyncDue(lastSyncUtc: string | null, now: Date, everyHours: number): boolean {
  return lastSyncUtc === null || now.getTime() - Date.parse(lastSyncUtc) >= everyHours * HOUR_MS - SLACK_MS;
}

/** Whether opening the app should pull LiftTrack now. */
export function refreshDue(lastSyncUtc: string | null, now: Date): boolean {
  return lastSyncUtc === null || now.getTime() - Date.parse(lastSyncUtc) >= REFRESH_AFTER_MS;
}

/** What opening the app refreshed: LiftTrack's result ("fresh" when it was pulled recently) and when each source last updated. */
export const refreshResultSchema = z.object({
  liftTrack: z.enum(["fresh", "synced", "not-connected", "expired", "failed"]),
  liftTrackSyncedAtUtc: z.iso.datetime().nullable(),
  garminSyncedAtUtc: z.iso.datetime().nullable(),
});
export type RefreshResult = z.infer<typeof refreshResultSchema>;
