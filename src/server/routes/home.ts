import { Hono } from "hono";
import { addDays, weekStartOf } from "../../core/dates";
import type { HomeView } from "../../core/home-view";
import { trendWeeks } from "../../core/signals";
import type { Bindings } from "../app";
import { loadTargets } from "../db/lifts";
import { loadTrainingInputs } from "../db/training";
import { loadDayLogs, loadPlan } from "../db/weeks";
import { countDeepSessions } from "../db/work";
import { BAD_TIME_ZONE, ownerDay } from "../owner-day";

export function homeRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    // The 12 trend weeks plus this week so far.
    const weekStart = weekStartOf(today);
    const [inputs, plan, muscleTargets, weekDays, deepDone] = await Promise.all([
      loadTrainingInputs(c.env.DB, today, trendWeeks(today)[0] ?? today),
      loadPlan(c.env.DB, weekStart),
      loadTargets(c.env.DB),
      loadDayLogs(c.env.DB, weekStart, today),
      countDeepSessions(c.env.DB, weekStart),
    ]);
    const view: HomeView = {
      ...inputs,
      // The schedule reaches 2 weeks ahead, for the next workout and a free day to move a missed one to.
      scheduled: inputs.scheduled.filter((w) => w.date <= addDays(today, 14)),
      plan: plan === null ? null : { targets: plan.targets, bigRocks: plan.bigRocks },
      muscleTargets,
      // Blocks logged by hand before the Productivity tab existed, plus finished deep work timers.
      deepWorkBlocksThisWeek: weekDays.reduce((sum, d) => sum + (d.deepWorkBlocks ?? 0), deepDone),
    };
    return c.json(view);
  });

  return routes;
}
