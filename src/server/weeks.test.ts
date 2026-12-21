import { describe, expect, it } from "vitest";
import {
  emptyPlan,
  emptyReview,
  weekHistorySchema,
  withRock,
  type WeekPlan,
} from "../core/week";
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
    expect(body).toEqual({ plan: emptyPlan("2026-12-21"), lastUpgrade: null });
  });

  it("saves and returns a locked plan", async () => {
    const { get, put } = testApp(friday);
    expect(
      (await put("/api/v1/weeks/2026-12-21/plan", lockedPlan)).status,
    ).toBe(200);
    expect(
      await (await get("/api/v1/weeks/2026-12-21/plan")).json(),
    ).toMatchObject({ plan: lockedPlan });
  });

  it("pre-fills next week's targets and shows last week's system upgrade", async () => {
    const { get, put } = testApp(friday);
    await put("/api/v1/weeks/2026-12-21/plan", lockedPlan);
    await put("/api/v1/weeks/2026-12-21/review", {
      ...emptyReview("2026-12-21", 1),
      nextWeekUpgrade: "Pack the bag",
    });
    const body = await (await get("/api/v1/weeks/2026-12-28/plan")).json();
    expect(body).toEqual({
      plan: emptyPlan("2026-12-28", lockedPlan.targets),
      lastUpgrade: "Pack the bag",
    });
  });

  it("refuses to lock a plan with an empty big rock", async () => {
    const { put } = testApp(friday);
    const incomplete = withRock(lockedPlan, 0, { text: "" });
    expect(
      (await put("/api/v1/weeks/2026-12-21/plan", incomplete)).status,
    ).toBe(400);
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
    expect(
      (
        await put("/api/v1/weeks/2026-12-21/plan", {
          ...lockedPlan,
          bigRocks: [...lockedPlan.bigRocks, lockedPlan.bigRocks[0]],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await put("/api/v1/weeks/2026-12-21/plan", {
          ...lockedPlan,
          ifThenRules: [rule, rule, rule],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await put("/api/v1/weeks/2026-12-22/plan", {
          ...lockedPlan,
          weekStart: "2026-12-22",
        })
      ).status,
    ).toBe(400);
    expect(
      (await put("/api/v1/weeks/2026-12-28/plan", lockedPlan)).status,
    ).toBe(400);
  });

  it("requires login", async () => {
    expect(
      (await testApp(friday).anonymous("/api/v1/weeks/2026-12-21/plan")).status,
    ).toBe(401);
  });
});

describe("week reviews", () => {
  it("returns an empty review, the week's plan and the scorecard from stored days", async () => {
    const { get, put, env } = testApp(friday);
    await put("/api/v1/weeks/2026-12-21/plan", lockedPlan);
    await env.DB.prepare(
      "INSERT INTO daily_logs (date, morning_protocol_done, bodyweight_kg, updated_at_utc) VALUES (?, 1, 70.2, 'x')",
    )
      .bind("2026-12-22")
      .run();
    const body = await (
      await get("/api/v1/weeks/2026-12-21/review")
    ).json<Record<string, unknown>>();
    expect(body.review).toEqual(emptyReview("2026-12-21", 1));
    expect(body.plan).toEqual(lockedPlan);
    expect(body.scorecard).toMatchObject({
      morningProtocolDays: 1,
      weightMedianKg: 70.2,
      bigRocks: { done: 0, total: 3 },
    });
  });

  it("saves a review", async () => {
    const { get, put } = testApp(friday);
    const review = {
      ...emptyReview("2026-12-21", 0),
      energyScore: 4,
      biggestWin: "Consistency",
      savedAtUtc: "2026-12-25T09:00:00.000Z",
    };
    expect((await put("/api/v1/weeks/2026-12-21/review", review)).status).toBe(
      200,
    );
    expect(
      (
        await (
          await get("/api/v1/weeks/2026-12-21/review")
        ).json<{ review: unknown }>()
      ).review,
    ).toEqual(review);
  });

  it("refuses scores out of range and a review of a future week", async () => {
    const { put } = testApp(friday);
    expect(
      (
        await put("/api/v1/weeks/2026-12-21/review", {
          ...emptyReview("2026-12-21", 0),
          focusScore: 9,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await put(
          "/api/v1/weeks/2026-12-28/review",
          emptyReview("2026-12-28", 0),
        )
      ).status,
    ).toBe(400);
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
    const body = weekHistorySchema.parse(
      await (await app.get("/api/v1/weeks/history")).json(),
    );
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
