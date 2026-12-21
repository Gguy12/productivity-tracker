import { Hono } from "hono";
import { isDateKey, weekStartOf } from "../../core/dates";
import { finishedAt, itemOf, sessionReviewSchema, startSessionSchema, type WorkView } from "../../core/work";
import type { Bindings } from "../app";
import { loadPlan } from "../db/weeks";
import {
  deleteWorkSession,
  endWorkSession,
  loadRunningSession,
  loadWorkSession,
  loadWorkSessions,
  saveSessionReview,
  startWorkSession,
} from "../db/work";
import { BAD_TIME_ZONE, ownerDay, type AppContext } from "../owner-day";

const NOT_FOUND = { error: "No such work session" } as const;

async function sessionFrom(c: AppContext) {
  const id = Number(c.req.param("id"));
  return Number.isInteger(id) ? loadWorkSession(c.env.DB, id) : null;
}

/** Deep work and shallow task timers, and the review after each one. */
export function workRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/work", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const weekStart = c.req.query("week") ?? weekStartOf(today);
    if (!isDateKey(weekStart) || weekStartOf(weekStart) !== weekStart) {
      return c.json({ error: "The week must start on a Sunday, as YYYY-MM-DD" }, 400);
    }
    const [plan, sessions] = await Promise.all([loadPlan(c.env.DB, weekStart), loadWorkSessions(c.env.DB, weekStart)]);
    const view: WorkView = { weekStart, plan: plan?.work ?? null, sessions };
    return c.json(view);
  });

  routes.post("/work/sessions", async (c) => {
    const start = startSessionSchema.safeParse(await c.req.json().catch(() => null));
    if (!start.success) return c.json({ error: "Send weekStart, kind (deep or shallow) and itemId" }, 400);
    const { weekStart, kind, itemId } = start.data;
    const plan = await loadPlan(c.env.DB, weekStart);
    // Title and length come from the saved plan, not from the browser.
    const item = plan === null ? null : itemOf(plan.work, kind, itemId);
    if (item === null) return c.json({ error: "That session isn't in the week's Kickoff" }, 404);
    if ((await loadRunningSession(c.env.DB)) !== null) return c.json({ error: "Another timer is still running" }, 409);
    const session = await startWorkSession(c.env.DB, { weekStart, kind, itemId, ...item, startedAtUtc: now().toISOString() });
    return c.json(session, 201);
  });

  routes.post("/work/sessions/:id/finish", async (c) => {
    const session = await sessionFrom(c);
    if (session === null) return c.json(NOT_FOUND, 404);
    if (session.endedAtUtc !== null) return c.json(session);
    const endedAtUtc = finishedAt(session, now());
    await endWorkSession(c.env.DB, session.id, endedAtUtc);
    return c.json({ ...session, endedAtUtc });
  });

  routes.put("/work/sessions/:id/review", async (c) => {
    const session = await sessionFrom(c);
    if (session === null) return c.json(NOT_FOUND, 404);
    const review = sessionReviewSchema.safeParse(await c.req.json().catch(() => null));
    if (!review.success || review.data.kind !== session.kind) return c.json({ error: `Send the ${session.kind} work review` }, 400);
    if (session.endedAtUtc === null) return c.json({ error: "Finish the timer first" }, 409);
    await saveSessionReview(c.env.DB, session.id, review.data);
    return c.json({ ...session, review: review.data });
  });

  // Cancelling throws away a running timer; a finished session is kept, so the week's record stays honest.
  routes.delete("/work/sessions/:id", async (c) => {
    const session = await sessionFrom(c);
    if (session === null) return c.json(NOT_FOUND, 404);
    if (session.endedAtUtc !== null) return c.json({ error: "Only a running timer can be cancelled" }, 409);
    await deleteWorkSession(c.env.DB, session.id);
    return c.body(null, 204);
  });

  return routes;
}
