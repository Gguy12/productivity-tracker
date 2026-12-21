import { Hono } from "hono";
import { addDays, mondayOf } from "../../core/dates";
import type { MuscleGroup } from "../../core/lifts";
import type { OverviewView } from "../../core/overview-view";
import type { Bindings } from "../app";
import { loadCardioSessions } from "../db/heart";
import { loadMuscleGroups, loadSets } from "../db/lifts";
import { loadDayLogs, loadPlan } from "../db/weeks";
import { BAD_TIME_ZONE, ownerDay } from "../owner-day";

// 12 weeks for the consistency map plus room for the 4-week and 7-day windows before the first day shown.
const DAYS_LOADED = 90 + 28;

export function overviewRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const since = addDays(today, -DAYS_LOADED);
    const [days, sets, sessions, plan] = await Promise.all([
      loadDayLogs(c.env.DB, since, today),
      loadSets(c.env.DB, since),
      loadCardioSessions(c.env.DB),
      loadPlan(c.env.DB, mondayOf(today)),
    ]);
    const exercises = [...new Set(sets.map((s) => s.exerciseName))];
    const muscleGroups: Record<string, MuscleGroup> = Object.fromEntries(
      (await loadMuscleGroups(c.env.DB, exercises)).flatMap((m) =>
        m.muscleGroup === null ? [] : [[m.exerciseName, m.muscleGroup]],
      ),
    );
    const view: OverviewView = {
      today,
      days,
      sets,
      sessions: sessions.filter((s) => s.date >= since && s.date <= today),
      muscleGroups,
      plan,
    };
    return c.json(view);
  });

  return routes;
}
