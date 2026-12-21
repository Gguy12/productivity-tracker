import { Hono } from "hono";
import { reminderSettingsSchema } from "../../core/reminders";
import { subscriptionSchema, type RemindersView } from "../../core/reminders-view";
import type { Bindings } from "../app";
import { deleteSubscription, loadReminderSettings, loadSent, saveReminderSettings, saveSubscription } from "../db/reminders";
import { BAD_TIME_ZONE, ownerDay } from "../owner-day";

export function reminderRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/reminders", async (c) => {
    const view: RemindersView = { publicKey: c.env.VAPID_PUBLIC_KEY ?? null, settings: await loadReminderSettings(c.env.DB) };
    return c.json(view);
  });

  routes.put("/reminders/settings", async (c) => {
    const settings = reminderSettingsSchema.safeParse(await c.req.json().catch(() => null));
    if (!settings.success) return c.json({ error: "Send true or false for each reminder" }, 400);
    await saveReminderSettings(c.env.DB, settings.data);
    return c.body(null, 204);
  });

  routes.post("/reminders/devices", async (c) => {
    const body = subscriptionSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Send the push subscription's https endpoint" }, 400);
    await saveSubscription(c.env.DB, body.data.endpoint, now());
    return c.body(null, 204);
  });

  routes.delete("/reminders/devices", async (c) => {
    const body = subscriptionSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Send the push subscription's https endpoint" }, 400);
    await deleteSubscription(c.env.DB, body.data.endpoint);
    return c.body(null, 204);
  });

  // The service worker asks this when a push wakes it, to know what to show.
  routes.get("/reminders/sent", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    return c.json(await loadSent(c.env.DB, today));
  });

  return routes;
}
