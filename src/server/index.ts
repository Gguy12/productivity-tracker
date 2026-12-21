import { createApp, type Bindings } from "./app";
import { syncLiftTrack } from "./lifttrack/lifttrack-sync";
import { runReminders } from "./reminders/run-reminders";

// LiftTrack is pulled every third hour; reminders are checked every hour, after the pull so a missed workout is current.
const LIFTTRACK_EVERY_HOURS = 3;

const fetcher: typeof fetch = (input, init) => fetch(input, init);
const app = createApp({ now: () => new Date(), fetch: fetcher });

export default {
  fetch: app.fetch,
  // Cloudflare runs this on the schedule in cloudflare.config.ts.
  async scheduled(controller: ScheduledController, env: Bindings) {
    const now = new Date(controller.scheduledTime);
    if (now.getUTCHours() % LIFTTRACK_EVERY_HOURS === 0) {
      const result = await syncLiftTrack(env, fetcher, now);
      if (result.status === "synced") console.log(`LiftTrack sync: ${result.newSessions} new sessions`);
      else console.warn(`LiftTrack sync ${result.status}${"detail" in result ? `: ${result.detail}` : ""}`);
    }
    const reminders = await runReminders(env, fetcher, now);
    console.log(`Reminders: ${reminders.status}${reminders.status === "sent" ? `, ${reminders.reminders} to ${reminders.devices} devices` : ""}`);
  },
} satisfies ExportedHandler<Bindings>;
