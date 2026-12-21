import { isValidTimeZone, localHour } from "../core/dates";
import { liftTrackDue } from "../core/schedule";
import { createApp, type Bindings } from "./app";
import { loadUpdateSchedule } from "./db/update-schedule";
import { logCalendarSync, syncWorkoutsToCalendar } from "./calendar-sync";
import { syncLiftTrack } from "./lifttrack/lifttrack-sync";
import { runReminders } from "./reminders/run-reminders";

// Runs every hour. LiftTrack is pulled on the hours the owner chose; reminders are checked after it, so a missed
// workout is current.

const fetcher: typeof fetch = (input, init) => fetch(input, init);
const app = createApp({ now: () => new Date(), fetch: fetcher });

export default {
  fetch: app.fetch,
  // Cloudflare runs this on the schedule in cloudflare.config.ts.
  async scheduled(controller: ScheduledController, env: Bindings) {
    const now = new Date(controller.scheduledTime);
    const schedule = await loadUpdateSchedule(env.DB);
    const hour = isValidTimeZone(env.OWNER_TIME_ZONE) ? localHour(now, env.OWNER_TIME_ZONE) : now.getUTCHours();
    if (liftTrackDue(hour, schedule.liftTrackEveryHours)) {
      const result = await syncLiftTrack(env, fetcher, now);
      if (result.status === "synced") console.log(`LiftTrack sync: ${result.newSessions} new sessions`);
      else console.warn(`LiftTrack sync ${result.status}${"detail" in result ? `: ${result.detail}` : ""}`);
      if (result.status === "synced") logCalendarSync(await syncWorkoutsToCalendar(env, fetcher, now));
    }
    const reminders = await runReminders(env, fetcher, now);
    console.log(`Reminders: ${reminders.status}${reminders.status === "sent" ? `, ${reminders.reminders} to ${reminders.devices} devices` : ""}`);
  },
} satisfies ExportedHandler<Bindings>;
