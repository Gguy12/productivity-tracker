import { describe, expect, it } from "vitest";
import { emptyPlan } from "../core/week";
import type { WorkPlan } from "../core/work";
import { savePlan } from "./db/weeks";
import { testApp } from "./testing/test-app";

const NOW = new Date("2026-12-21T08:00:00Z");
const WEEK = "2026-12-20";
const WORK: WorkPlan = {
  deepGoal: "Ship the thesis draft",
  deepSessions: [{ id: "d1", title: "Chapter 2" }],
  shallowTasks: [{ id: "s1", title: "Clean the room", durationMin: 15 }],
};
const DEEP_REVIEW = { kind: "deep", focusScore: 4, output: "some", distractions: 2, phoneAway: true, challenge: "right", energyScore: 3, nextStep: "Fix figure 3" };

async function appWithPlan(now = NOW) {
  const app = testApp(now);
  await savePlan(app.env.DB, { ...emptyPlan(WEEK), work: WORK });
  return app;
}

async function startDeep(app: Awaited<ReturnType<typeof appWithPlan>>) {
  return app.postJson("/api/v1/work/sessions", { weekStart: WEEK, kind: "deep", itemId: "d1" });
}

describe("GET /api/v1/work", () => {
  it("shows this week's plan and no sessions yet", async () => {
    const app = await appWithPlan();
    expect(await (await app.get("/api/v1/work")).json()).toEqual({ weekStart: WEEK, plan: WORK, sessions: [] });
  });

  it("has no plan for a week without Kickoff", async () => {
    expect(await (await testApp(NOW).get("/api/v1/work?week=2026-12-27")).json()).toEqual({ weekStart: "2026-12-27", plan: null, sessions: [] });
  });

  it("refuses a week that doesn't start on a Sunday", async () => {
    expect((await testApp(NOW).get("/api/v1/work?week=2026-12-21")).status).toBe(400);
  });

  it("needs login", async () => {
    expect((await testApp(NOW).anonymous("/api/v1/work")).status).toBe(401);
  });
});

describe("running a timer", () => {
  it("starts a 3-hour deep work session with the planned title", async () => {
    const response = await startDeep(await appWithPlan());
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ kind: "deep", title: "Chapter 2", plannedSec: 10800, startedAtUtc: NOW.toISOString(), endedAtUtc: null });
  });

  it("starts a shallow task with its own length", async () => {
    const app = await appWithPlan();
    const response = await app.postJson("/api/v1/work/sessions", { weekStart: WEEK, kind: "shallow", itemId: "s1" });
    expect(await response.json()).toMatchObject({ title: "Clean the room", plannedSec: 900 });
  });

  it("refuses an item that isn't in the plan", async () => {
    const app = await appWithPlan();
    expect((await app.postJson("/api/v1/work/sessions", { weekStart: WEEK, kind: "deep", itemId: "gone" })).status).toBe(404);
  });

  it("refuses bad input", async () => {
    expect((await (await appWithPlan()).postJson("/api/v1/work/sessions", { kind: "nap" })).status).toBe(400);
  });

  it("runs only one timer at a time", async () => {
    const app = await appWithPlan();
    await startDeep(app);
    expect((await app.postJson("/api/v1/work/sessions", { weekStart: WEEK, kind: "shallow", itemId: "s1" })).status).toBe(409);
  });

  it("finishes early at the current time", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    const later = testApp(new Date("2026-12-21T09:30:00Z"), { DB: app.env.DB });
    expect(await (await later.postJson(`/api/v1/work/sessions/${id}/finish`, {})).json()).toMatchObject({ endedAtUtc: "2026-12-21T09:30:00.000Z" });
  });

  it("finishes late at the planned end, so time away doesn't count", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    const muchLater = testApp(new Date("2026-12-21T18:00:00Z"), { DB: app.env.DB });
    expect(await (await muchLater.postJson(`/api/v1/work/sessions/${id}/finish`, {})).json()).toMatchObject({ endedAtUtc: "2026-12-21T11:00:00.000Z" });
  });

  it("can't find a session that doesn't exist", async () => {
    expect((await (await appWithPlan()).postJson("/api/v1/work/sessions/99/finish", {})).status).toBe(404);
  });

  it("cancels a running timer without keeping it", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    expect((await app.delete(`/api/v1/work/sessions/${id}`)).status).toBe(204);
    expect(await (await app.get("/api/v1/work")).json()).toMatchObject({ sessions: [] });
  });

  it("keeps a finished session when asked to cancel it", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    await app.postJson(`/api/v1/work/sessions/${id}/finish`, {});
    expect((await app.delete(`/api/v1/work/sessions/${id}`)).status).toBe(409);
  });
});

describe("the review after a session", () => {
  async function finishedDeep() {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    await app.postJson(`/api/v1/work/sessions/${id}/finish`, {});
    return { app, id };
  }

  it("saves the answers on the session", async () => {
    const { app, id } = await finishedDeep();
    expect((await app.put(`/api/v1/work/sessions/${id}/review`, DEEP_REVIEW)).status).toBe(200);
    expect(await (await app.get("/api/v1/work")).json()).toMatchObject({ sessions: [{ id, review: DEEP_REVIEW }] });
  });

  it("refuses answers for the other kind of session", async () => {
    const { app, id } = await finishedDeep();
    expect((await app.put(`/api/v1/work/sessions/${id}/review`, { kind: "shallow", output: "all", note: "" })).status).toBe(400);
  });

  it("refuses a review while the timer still runs", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    expect((await app.put(`/api/v1/work/sessions/${id}/review`, DEEP_REVIEW)).status).toBe(409);
  });

  it("refuses a focus score out of range", async () => {
    const { app, id } = await finishedDeep();
    expect((await app.put(`/api/v1/work/sessions/${id}/review`, { ...DEEP_REVIEW, focusScore: 9 })).status).toBe(400);
  });
});

describe("deep work counts toward the week", () => {
  it("adds finished deep sessions to Home and the Wrap-Up scorecard", async () => {
    const app = await appWithPlan();
    const { id } = await (await startDeep(app)).json<{ id: number }>();
    await app.postJson(`/api/v1/work/sessions/${id}/finish`, {});
    expect(await (await app.get("/api/v1/home")).json()).toMatchObject({ deepWorkBlocksThisWeek: 1 });
    expect(await (await app.get(`/api/v1/weeks/${WEEK}/review`)).json()).toMatchObject({ scorecard: { deepWorkBlocks: { done: 1 } } });
  });
});
