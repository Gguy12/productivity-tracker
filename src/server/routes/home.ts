import { Hono } from "hono";
import { addDays } from "../../core/dates";
import type { HomeView } from "../../core/home-view";
import type { MuscleGroup } from "../../core/lifts";
import { trendWeeks } from "../../core/signals";
import type { Bindings } from "../app";
import { loadDayReadings } from "../db/checkins";
import { loadCardioSessions } from "../db/heart";
import { loadMuscleGroups, loadSets } from "../db/lifts";
import { loadSchedule, loadWorkoutGoals } from "../db/lifttrack";
import { BAD_TIME_ZONE, ownerDay } from "../owner-day";

export function homeRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    // The 12 trend weeks plus this week so far.
    const since = trendWeeks(today)[0] ?? today;
    const [sets, sessions, days, scheduled, goals] = await Promise.all([
      loadSets(c.env.DB, since),
      loadCardioSessions(c.env.DB),
      loadDayReadings(c.env.DB, since, today),
      loadSchedule(c.env.DB, since),
      loadWorkoutGoals(c.env.DB, since),
    ]);
    const exercises = [...new Set(sets.map((s) => s.exerciseName))];
    const muscleGroups: Record<string, MuscleGroup> = Object.fromEntries(
      (await loadMuscleGroups(c.env.DB, exercises)).flatMap((m) => (m.muscleGroup === null ? [] : [[m.exerciseName, m.muscleGroup]])),
    );
    const view: HomeView = {
      today,
      sets: sets.filter((s) => s.date <= today),
      sessions: sessions.filter((s) => s.date >= since && s.date <= today),
      days,
      // The schedule reaches 2 weeks ahead, for the next workout and a free day to move a missed one to.
      scheduled: scheduled.filter((w) => w.date <= addDays(today, 14)),
      goals,
      muscleGroups,
    };
    return c.json(view);
  });

  return routes;
}
