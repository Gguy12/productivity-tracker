import { Hono } from "hono";
import { z } from "zod";
import { addDays, isDateKey, weekStartOf, type DateKey } from "../../core/dates";
import {
  emptyPlan,
  emptyReview,
  isReadyToLock,
  scorecardFor,
  type WeekHistoryEntry,
  weekPlanSchema,
  weekReviewSchema,
  weekToPlan,
  weekToReview,
} from "../../core/week";
import { weekTraining } from "../../core/signals";
import { recurringReasons, suggestWorkouts, withMissed, type PlanCoach } from "../../core/week-coach";
import type { Bindings } from "../app";
import { loadTrainingInputs } from "../db/training";
import { loadDayLogs, loadPlan, loadPlanBefore, loadReview, loadSleep, savePlan, saveReview } from "../db/weeks";
import { countDeepSessions } from "../db/work";
import { BAD_TIME_ZONE, ownerDay, type AppContext } from "../owner-day";

// Enough days before the week for the 30-day HRV baseline.
const BASELINE_DAYS = 30;
const HISTORY_WEEKS = 8;
// Weeks looked back on for the workout suggestion and for miss reasons that keep coming back.
const COACH_WEEKS = 8;

function isWeekStart(weekStart: string): boolean {
  return isDateKey(weekStart) && weekStartOf(weekStart) === weekStart;
}

function badRequest(c: AppContext, message: string, issues?: z.core.$ZodIssue[]) {
  return c.json({ error: message, ...(issues ? { issues } : {}) }, 400);
}

async function bodyOf(c: AppContext): Promise<unknown> {
  return c.req.json().catch(() => null);
}

/** Weeks before the first lift on record are unknown, not weeks of zero sessions. */
function firstLiftOn(sets: { date: DateKey }[]): DateKey | null {
  return sets.reduce<DateKey | null>((first, s) => (first === null || s.date < first ? s.date : first), null);
}

export function weekRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/current", (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    return c.json({
      planWeekStart: weekToPlan(today),
      reviewWeekStart: weekToReview(today),
    });
  });

  routes.get("/:weekStart/plan", async (c) => {
    const weekStart = c.req.param("weekStart");
    if (!isWeekStart(weekStart)) return badRequest(c, "The week must start on a Sunday, as YYYY-MM-DD");
    const previousWeek: DateKey = addDays(weekStart, -7);
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const pastWeeks = Array.from({ length: COACH_WEEKS }, (_, i) => addDays(weekStart, -7 * (COACH_WEEKS - i)));
    const [stored, earlier, lastReview, inputs, reviews] = await Promise.all([
      loadPlan(c.env.DB, weekStart),
      loadPlanBefore(c.env.DB, weekStart),
      loadReview(c.env.DB, previousWeek),
      loadTrainingInputs(c.env.DB, today, pastWeeks[0] ?? weekStart),
      Promise.all(pastWeeks.map((w) => loadReview(c.env.DB, w))),
    ]);
    const weeks = pastWeeks.map((w) => weekTraining(inputs, inputs.goals, w));
    // The goal for the week being planned may not exist in LiftTrack yet; the latest known one stands in.
    const goal = inputs.goals.find((g) => g.weekStart === weekStart)?.goal ?? inputs.goals.at(-1)?.goal ?? null;
    const firstLift = firstLiftOn(inputs.sets);
    const liftsByWeek = weeks.map((w) => (firstLift === null || addDays(w.weekStart, 6) < firstLift ? null : w.liftSessions));
    const coach: PlanCoach = {
      lastWeek: weeks.at(-1) ?? weekTraining(inputs, inputs.goals, previousWeek),
      suggestion: suggestWorkouts(liftsByWeek, goal),
      recurring: recurringReasons(reviews.flatMap((r) => r?.misses ?? [])),
    };
    return c.json({
      plan: stored ?? emptyPlan(weekStart, earlier?.targets),
      lastUpgrade: lastReview?.nextWeekUpgrade.trim() ? lastReview.nextWeekUpgrade : null,
      coach,
    });
  });

  routes.put("/:weekStart/plan", async (c) => {
    const weekStart = c.req.param("weekStart");
    if (!isWeekStart(weekStart)) return badRequest(c, "The week must start on a Sunday, as YYYY-MM-DD");
    const parsed = weekPlanSchema.safeParse(await bodyOf(c));
    if (!parsed.success) return badRequest(c, "Invalid week plan", parsed.error.issues);
    const plan = parsed.data;
    if (plan.weekStart !== weekStart) return badRequest(c, "The plan is for a different week");
    if (plan.lockedAtUtc !== null && !isReadyToLock(plan)) {
      return badRequest(c, "Write all 3 big rocks and complete every if-then rule before locking the week");
    }
    await savePlan(c.env.DB, plan);
    return c.json(plan);
  });

  // Before "/:weekStart/..." so "history" is never read as a week.
  routes.get("/history", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const lastWeek = addDays(weekStartOf(today), -7);
    const firstWeek = addDays(lastWeek, -7 * (HISTORY_WEEKS - 1));
    const days = await loadDayLogs(c.env.DB, addDays(firstWeek, -BASELINE_DAYS), addDays(lastWeek, 6));
    const weekStarts = Array.from({ length: HISTORY_WEEKS }, (_, i) => addDays(lastWeek, -7 * i));
    const weeks = await Promise.all(
      weekStarts.map(async (weekStart) => {
        const [plan, review, deepDone] = await Promise.all([
          loadPlan(c.env.DB, weekStart),
          loadReview(c.env.DB, weekStart),
          countDeepSessions(c.env.DB, weekStart),
        ]);
        const entry: WeekHistoryEntry = {
          weekStart,
          scorecard: scorecardFor(weekStart, days, plan, deepDone),
          scores: review
            ? {
                energy: review.energyScore,
                training: review.trainingScore,
                focus: review.focusScore,
              }
            : null,
        };
        return entry;
      }),
    );
    return c.json({ weeks });
  });

  routes.get("/:weekStart/review", async (c) => {
    const weekStart = c.req.param("weekStart");
    if (!isWeekStart(weekStart)) return badRequest(c, "The week must start on a Sunday, as YYYY-MM-DD");
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const [plan, stored, days, inputs, sleep, deepDone] = await Promise.all([
      loadPlan(c.env.DB, weekStart),
      loadReview(c.env.DB, weekStart),
      loadDayLogs(c.env.DB, addDays(weekStart, -BASELINE_DAYS), addDays(weekStart, 6)),
      loadTrainingInputs(c.env.DB, today, weekStart),
      loadSleep(c.env.DB, weekStart, addDays(weekStart, 6)),
      countDeepSessions(c.env.DB, weekStart),
    ]);
    const training = weekTraining(inputs, inputs.goals, weekStart);
    const review = stored ?? emptyReview(weekStart, plan?.ifThenRules.length ?? 0);
    return c.json({
      // Pre-filled with this week's missed workouts, so only the reasons are left to give.
      review: { ...review, misses: withMissed(review.misses, training.missed) },
      plan,
      scorecard: scorecardFor(weekStart, days, plan, deepDone),
      training,
      sleep,
    });
  });

  routes.put("/:weekStart/review", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const weekStart = c.req.param("weekStart");
    if (!isWeekStart(weekStart) || weekStart > weekStartOf(today)) {
      return badRequest(c, "Only this week or an earlier one can be reviewed");
    }
    const parsed = weekReviewSchema.safeParse(await bodyOf(c));
    if (!parsed.success) return badRequest(c, "Invalid week review", parsed.error.issues);
    if (parsed.data.weekStart !== weekStart) return badRequest(c, "The review is for a different week");
    await saveReview(c.env.DB, parsed.data);
    return c.json(parsed.data);
  });

  return routes;
}
