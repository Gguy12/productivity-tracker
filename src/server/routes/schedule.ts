import { Hono } from "hono";
import { scheduleSchema } from "../../core/schedule";
import type { Bindings } from "../app";
import { loadUpdateSchedule, saveUpdateSchedule } from "../db/update-schedule";

export function scheduleRoutes() {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/", async (c) => c.json(await loadUpdateSchedule(c.env.DB)));

  routes.put("/", async (c) => {
    const schedule = scheduleSchema.safeParse(await c.req.json().catch(() => null));
    if (!schedule.success) return c.json({ error: "Send update gaps of 1, 2, 3, 6, 12 or 24 hours, reminder hours 0 to 23 and places with a valid lat and lng" }, 400);
    await saveUpdateSchedule(c.env.DB, schedule.data);
    return c.json(schedule.data);
  });

  return routes;
}
