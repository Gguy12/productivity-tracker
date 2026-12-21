import { createApp, type Bindings } from "./app";
import { syncLiftTrack } from "./lifttrack/lifttrack-sync";

const fetcher: typeof fetch = (input, init) => fetch(input, init);
const app = createApp({ now: () => new Date(), fetch: fetcher });

export default {
  fetch: app.fetch,
  // Cloudflare runs this on the schedule in cloudflare.config.ts.
  async scheduled(_controller: ScheduledController, env: Bindings) {
    const result = await syncLiftTrack(env, fetcher, new Date());
    if (result.status === "synced") console.log(`LiftTrack sync: ${result.newSessions} new sessions`);
    else console.warn(`LiftTrack sync ${result.status}${"detail" in result ? `: ${result.detail}` : ""}`);
  },
} satisfies ExportedHandler<Bindings>;
