import { addDays, isValidTimeZone, localDateKey, localHour, weekStartOf, type DateKey } from "../../core/dates";
import { dueReminders, type ReminderKind, type ReminderState } from "../../core/reminders";
import { missedWorkouts } from "../../core/signals";
import { weekToPlan } from "../../core/week";
import type { Bindings } from "../app";
import { loadDayReadings } from "../db/checkins";
import { loadSets } from "../db/lifts";
import { loadSchedule } from "../db/lifttrack";
import { deleteSubscription, loadReminderSettings, loadSentKinds, loadSubscriptions, recordSent } from "../db/reminders";
import type { SqlDatabase } from "../db/sql";
import { loadUpdateSchedule } from "../db/update-schedule";
import { loadPlan, loadReview } from "../db/weeks";
import { sendPush, type VapidKeys } from "../push/web-push";

export type ReminderRun = { status: "sent"; reminders: number; devices: number } | { status: "nothing-due" | "no-devices" | "not-set-up" };

export function vapidKeys(env: Bindings): VapidKeys | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.OWNER_EMAIL) return null;
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: `mailto:${env.OWNER_EMAIL}` };
}

async function reminderState(db: SqlDatabase, today: DateKey): Promise<ReminderState> {
  const yesterday = addDays(today, -1);
  const [readings, scheduled, sets, plan, review] = await Promise.all([
    loadDayReadings(db, today, today),
    loadSchedule(db, yesterday),
    loadSets(db, yesterday),
    loadPlan(db, weekToPlan(today)),
    loadReview(db, weekStartOf(today)),
  ]);
  return {
    weighedInToday: readings.some((d) => d.bodyweightKg !== null),
    missedYesterday: missedWorkouts(scheduled, sets, today).filter((w) => w.date === yesterday).map((w) => w.workoutName),
    nextWeekLocked: plan?.lockedAtUtc != null,
    weekReviewed: review?.savedAtUtc != null,
  };
}

/** Runs every hour: sends the reminders that are due and not sent yet today, to every device that turned them on. */
/** Sends what is due now; `arrivedFor` is a reminder whose place the owner just reached. */
export async function runReminders(env: Bindings, fetcher: typeof fetch, now: Date, arrivedFor: ReminderKind | null = null): Promise<ReminderRun> {
  const keys = vapidKeys(env);
  if (keys === null || !isValidTimeZone(env.OWNER_TIME_ZONE)) return { status: "not-set-up" };
  const devices = await loadSubscriptions(env.DB);
  // Nothing is marked sent without a device, so turning reminders on later the same day still gets today's.
  if (devices.length === 0) return { status: "no-devices" };

  const today = localDateKey(now, env.OWNER_TIME_ZONE);
  const [settings, sentToday, state, schedule] = await Promise.all([
    loadReminderSettings(env.DB),
    loadSentKinds(env.DB, today),
    reminderState(env.DB, today),
    loadUpdateSchedule(env.DB),
  ]);
  const due = dueReminders({ date: today, hour: localHour(now, env.OWNER_TIME_ZONE) }, settings, sentToday, state, schedule.reminderTimes, {
    places: schedule.reminderPlaces,
    arrivedFor,
  });
  if (due.length === 0) return { status: "nothing-due" };

  // Recorded before the push, so the woken device finds them.
  await recordSent(env.DB, due, now);
  for (const endpoint of devices) {
    if ((await sendPush(fetcher, endpoint, keys, now)) === "gone") await deleteSubscription(env.DB, endpoint);
  }
  return { status: "sent", reminders: due.length, devices: devices.length };
}
