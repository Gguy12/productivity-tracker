import { describe, expect, it } from "vitest";
import { addDays } from "../core/dates";
import { emptyPlan, emptyReview, weekHistorySchema, withRock, type WeekPlan, type WeekReview } from "../core/week";
import { upsertRecoveryDays } from "./db/heart";
import { saveSchedule, saveWorkoutGoal } from "./db/lifttrack";
import { testApp } from "./testing/test-app";

const friday = new Date("2026-12-25T09:00:00Z");

const lockedPlan: WeekPlan = {
  ...emptyPlan("2026-12-21"),
  bigRocks: [
    { area: "work", text: "Ship it", done: false },
    { area: "training", text: "All lifts", done: false },
    { area: "personal", text: "Read", done: false },
  ],
  ifThenRules: [
    {
      obstacle: "Late train",
      ifCue: "home after 19:30",
      thenAction: "short session",
    },
  ],
  targets: {
    liftingSessions: 5,
    cardioSessions: 3,
    dailyKcal: 2500,
    deepWorkBlocks: 8,
  },
  lockedAtUtc: "2026-12-21T07:00:00.000Z",
};

describe("GET /api/v1/weeks/current", () => {
  it("names the week to plan and the week to review in the owner's time zone", async () => {
    const saturday = testApp(new Date("2026-12-26T09:00:00Z"));
    expect(await (await saturday.get("/api/v1/weeks/current")).json()).toEqual({
      planWeekStart: "2026-12-28",
      reviewWeekStart: "2026-12-21",
    });
  });
});

describe("week plans", () => {
  it("starts an unsaved week empty, with starter targets and no upgrade hint", async () => {
    const { get } = testApp(friday);
    const body = await (await get("/api/v1/weeks/2026-12-21/plan")).json();
    expect(body).toMatchObject({ plan: emptyPlan("2026-12-21"), lastUpgrade: null, coach: { suggestion: null, recurring: [] } });
  });

  it("saves and returns a locked plan", async () => {
    const { get, put } = testApp(friday);
    expect((await put("/api/v1/weeks/2026-12-21/plan", lockedPlan)).status).toBe(200);
    expect(await (await get("/api/v1/weeks/2026-12-21/plan")).json()).toMatchObject({ plan: lockedPlan });
  });

  it("pre-fills next week's targets and shows last week's system upgrade", async () => {
    const { get, put } = testApp(friday);
    await put("/api/v1/weeks/2026-12-21/plan", lockedPlan);
    await put("/api/v1/weeks/2026-12-21/review", {
      ...emptyReview("2026-12-21", 1),
      nextWeekUpgrade: "Pack the bag",
    });
    const body = await (await get("/api/v1/weeks/2026-12-28/plan")).json();
    expect(body).toMatchObject({
      plan: emptyPlan("2026-12-28", lockedPlan.targets),
      lastUpgrade: "Pack the bag",
    });
  });

  it("refuses to lock a plan with an empty big rock", async () => {
    const { put } = testApp(friday);
    const incomplete = withRock(lockedPlan, 0, { text: "" });
    expect((await put("/api/v1/weeks/2026-12-21/plan", incomplete)).status).toBe(400);
    expect(
      (
        await put("/api/v1/weeks/2026-12-21/plan", {
          ...incomplete,
          lockedAtUtc: null,
        })
      ).status,
    ).toBe(200);
  });

  it("refuses more than 3 rocks, more than 2 rules, and a week that doesn't start on Monday", async () => {
    const { put } = testApp(friday);
    const rule = lockedPlan.ifThenRules[0];
    expect((await put("/api/v1/weeks/2026-12-21/plan", { ...lockedPlan, bigRocks: [...lockedPlan.bigRocks, lockedPlan.bigRocks[0]] })).status).toBe(400);
    expect((await put("/api/v1/weeks/2026-12-21/plan", { ...lockedPlan, ifThenRules: [rule, rule, rule] })).status).toBe(400);
    expect((await put("/api/v1/weeks/2026-12-22/plan", { ...lockedPlan, weekStart: "2026-12-22" })).status).toBe(400);
    expect((await put("/api/v1/weeks/2026-12-28/plan", lockedPlan)).status).toBe(400);
  });

  it("requires login", async () => {
    expect((await testApp(friday).anonymous("/api/v1/weeks/2026-12-21/plan")).status).toBe(401);
  });
});

describe("week reviews", () => {
  it("returns an empty review, the week's plan and the scorecard from stored days", async () => {
    const { get, put, env } = testApp(friday);
    await put("/api/v1/weeks/2026-12-21/plan", lockedPlan);
    await env.DB.prepare("INSERT INTO daily_logs (date, morning_protocol_done, bodyweight_kg, updated_at_utc) VALUES (?, 1, 70.2, 'x')")
      .bind("2026-12-22")
      .run();
    const body = await (await get("/api/v1/weeks/2026-12-21/review")).json<Record<string, unknown>>();
    expect(body.review).toEqual(emptyReview("2026-12-21", 1));
    expect(body.plan).toEqual(lockedPlan);
    expect(body.scorecard).toMatchObject({ morningProtocolDays: 1, weightMedianKg: 70.2, bigRocks: { done: 0, total: 3 } });
  });

  it("saves a review", async () => {
    const { get, put } = testApp(friday);
    const review = { ...emptyReview("2026-12-21", 0), energyScore: 4, biggestWin: "Consistency", savedAtUtc: "2026-12-25T09:00:00.000Z" };
    expect((await put("/api/v1/weeks/2026-12-21/review", review)).status).toBe(200);
    expect((await (await get("/api/v1/weeks/2026-12-21/review")).json<{ review: unknown }>()).review).toEqual(review);
  });

  it("refuses scores out of range and a review of a future week", async () => {
    const { put } = testApp(friday);
    expect((await put("/api/v1/weeks/2026-12-21/review", { ...emptyReview("2026-12-21", 0), focusScore: 9 })).status).toBe(400);
    expect((await put("/api/v1/weeks/2026-12-28/review", emptyReview("2026-12-28", 0))).status).toBe(400);
  });
});

describe("GET /api/v1/weeks/history", () => {
  it("gives the 8 weeks before this one, newest first, with scores where a review was saved", async () => {
    const app = testApp(new Date("2026-12-23T09:00:00Z"));
    await app.put("/api/v1/checkin/2026-12-15", { morningProtocolDone: true });
    await app.put("/api/v1/weeks/2026-12-14/review", {
      ...emptyReview("2026-12-14", 0),
      energyScore: 4,
    });
    const body = weekHistorySchema.parse(await (await app.get("/api/v1/weeks/history")).json());
    expect(body.weeks.map((w) => w.weekStart)).toEqual([
      "2026-12-14",
      "2026-12-07",
      "2026-11-30",
      "2026-11-23",
      "2026-11-16",
      "2026-11-09",
      "2026-11-02",
      "2026-10-26",
    ]);
    expect(body.weeks[0]?.scores?.energy).toBe(4);
    expect(body.weeks[0]?.scorecard.morningProtocolDays).toBe(1);
    expect(body.weeks[1]?.scores).toBeNull();
  });
});

describe("week coaching", () => {
  const csv = (rows: string[]) => ["date,workout_name,exercise_name,reps,weight", ...rows].join("\n");

  it("pre-fills Week end with the workouts missed this week, and keeps a reason once given", async () => {
    const app = testApp(friday);
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-22", workoutName: "Legs" }, { date: "2026-12-23", workoutName: "Push" }]);
    await app.post("/api/v1/lifts/import", csv(["2026-12-23,Push,Bench Press,5,80"]), "text/csv");

    const first = await (await app.get("/api/v1/weeks/2026-12-21/review")).json<{ review: WeekReview; training: unknown }>();
    expect(first.review.misses).toEqual([{ date: "2026-12-22", workoutName: "Legs", reason: null, note: "" }]);
    expect(first.training).toEqual({ weekStart: "2026-12-21", done: 1, liftSessions: 1, goal: null, missed: [{ date: "2026-12-22", workoutName: "Legs" }] });

    const answered = { ...first.review, misses: [{ date: "2026-12-22", workoutName: "Legs", reason: "work", note: "Late meeting" }] };
    expect((await app.put("/api/v1/weeks/2026-12-21/review", answered)).status).toBe(200);
    const again = await (await app.get("/api/v1/weeks/2026-12-21/review")).json<{ review: WeekReview }>();
    expect(again.review.misses).toEqual(answered.misses);
  });

  it("refuses a miss reason it doesn't know", async () => {
    const review = { ...emptyReview("2026-12-21", 0), misses: [{ date: "2026-12-22", workoutName: "Legs", reason: "aliens", note: "" }] };
    expect((await testApp(friday).put("/api/v1/weeks/2026-12-21/review", review)).status).toBe(400);
  });

  it("suggests a realistic number of lifting sessions from recent weeks, below the LiftTrack goal", async () => {
    // Monday 2026-12-28 is planned on Saturday 2026-12-26. Lifting: 2 sessions in each of the 4 weeks before.
    const app = testApp(new Date("2026-12-26T09:00:00Z"));
    const mondays = ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"];
    await app.post("/api/v1/lifts/import", csv(mondays.flatMap((m) => [`${m},A,Squat,5,100`, `${addDays(m, 2)},B,Squat,5,100`])), "text/csv");
    await saveWorkoutGoal(app.env.DB, "2026-12-21", 5);

    const body = await (await app.get("/api/v1/weeks/2026-12-28/plan")).json<{ coach: { suggestion: unknown; lastWeek: { done: number; goal: number } } }>();
    expect(body.coach.suggestion).toEqual({ workouts: 3, why: "Last 4 weeks: 2, 2, 2, 2. Aim one above your usual, building back to 5." });
    expect(body.coach.lastWeek).toMatchObject({ done: 2, goal: 5 });
  });

  it("names miss reasons that keep coming back", async () => {
    const app = testApp(new Date("2026-12-26T09:00:00Z"));
    for (const week of ["2026-12-07", "2026-12-14"]) {
      const misses = [{ date: addDays(week, 1), workoutName: "Legs", reason: "tired", note: "" }];
      await app.put(`/api/v1/weeks/${week}/review`, { ...emptyReview(week, 0), misses });
    }
    const body = await (await app.get("/api/v1/weeks/2026-12-28/plan")).json<{ coach: { recurring: unknown } }>();
    expect(body.coach.recurring).toEqual([{ reason: "tired", count: 2 }]);
  });
});

describe("week end checks", () => {
  it("saves stress and pain, and gives the week's average sleep from Garmin", async () => {
    const app = testApp(friday);
    // Two nights in the week, one the week before that must not count.
    await upsertRecoveryDays(app.env.DB, [{ date: "2026-12-21", sleepDurationSec: 6 * 3600 }, { date: "2026-12-22", sleepDurationSec: 7 * 3600 }, { date: "2026-12-20", sleepDurationSec: 3600 }], friday);
    const review = { ...emptyReview("2026-12-21", 0), stressScore: 4, painNote: "Left knee" };
    expect((await app.put("/api/v1/weeks/2026-12-21/review", review)).status).toBe(200);
    const body = await (await app.get("/api/v1/weeks/2026-12-21/review")).json<{ review: WeekReview; sleep: unknown }>();
    expect(body.review).toMatchObject({ stressScore: 4, painNote: "Left knee" });
    expect(body.sleep).toEqual({ avgHours: 6.5, nights: 2 });
  });

  it("refuses a stress score outside 1 to 5", async () => {
    expect((await testApp(friday).put("/api/v1/weeks/2026-12-21/review", { ...emptyReview("2026-12-21", 0), stressScore: 6 })).status).toBe(400);
  });
});
