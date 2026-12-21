import { Hono } from "hono";
import { isValidTimeZone, localDateKey } from "../core/dates";
import { workoutForDay } from "../core/plan";
import type { TodayView } from "../core/today";
import { DEMO_PLAN, DEMO_RECOVERY, DEMO_SYNC_AGE_SEC } from "./demo/demo-data";
import { isPublicRoute } from "./public-routes";

export type Bindings = {
  DEMO_MODE: string;
  OWNER_TIME_ZONE: string;
};

type AppOptions = {
  // Passed in so tests can fix the clock.
  now: () => Date;
};

export function createApp({ now }: AppOptions) {
  const app = new Hono<{ Bindings: Bindings }>().basePath("/api/v1");

  app.use(async (c, next) => {
    if (isPublicRoute(c.req.method, c.req.path) || c.env.DEMO_MODE === "true") {
      await next();
      return;
    }
    // Login arrives in milestone 3. Until then only demo mode can read data.
    return c.json({ error: "Login required" }, 401);
  });

  app.get("/health", (c) => c.json({ status: "ok" }));

  app.get("/today", (c) => {
    const timeZone = c.env.OWNER_TIME_ZONE;
    if (!isValidTimeZone(timeZone)) {
      return c.json({ error: "Server setting OWNER_TIME_ZONE is not a valid time zone" }, 500);
    }
    const instant = now();
    const date = localDateKey(instant, timeZone);
    const view: TodayView = {
      date,
      workout: workoutForDay(DEMO_PLAN, date),
      recovery: DEMO_RECOVERY,
      syncedAt: new Date(instant.getTime() - DEMO_SYNC_AGE_SEC * 1000).toISOString(),
    };
    return c.json(view);
  });

  return app;
}
