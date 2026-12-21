import { describe, expect, it } from "vitest";
import { homeViewSchema } from "../core/home-view";
import { DEFAULT_TARGET_BANDS } from "../core/lifts";
import { emptyPlan } from "../core/week";
import { saveSchedule, saveWorkoutGoal } from "./db/lifttrack";
import { testApp } from "./testing/test-app";

const now = new Date("2026-12-24T09:00:00Z"); // a Thursday

async function view(app: ReturnType<typeof testApp>) {
  const response = await app.get("/api/v1/home");
  expect(response.status).toBe(200);
  return homeViewSchema.parse(await response.json());
}

describe("GET /api/v1/home", () => {
  it("is empty with no data yet", async () => {
    expect(await view(testApp(now))).toEqual({
      today: "2026-12-24", sets: [], sessions: [], days: [], scheduled: [], goals: [], muscleGroups: {},
      plan: null, muscleTargets: DEFAULT_TARGET_BANDS, deepWorkBlocksThisWeek: 0,
    });
  });

  it("returns the trend window's lifts, weigh-ins, schedule and goals", async () => {
    const app = testApp(now);
    await app.put("/api/v1/checkin/2026-12-23", { bodyweightKg: 72.4 });
    await app.post("/api/v1/lifts/import", "date,exercise_name,reps,weight\n2026-12-22,Back Squat,5,100\n2026-01-01,Back Squat,5,90", "text/csv");
    await saveSchedule(app.env.DB, "2026-12-20", [{ date: "2026-12-22", workoutName: "Legs" }, { date: "2027-02-01", workoutName: "Far off" }]);
    await saveWorkoutGoal(app.env.DB, "2026-12-21", 5);

    const home = await view(app);
    expect(home.days).toEqual([{ date: "2026-12-23", bodyweightKg: 72.4, hrvMs: null, restingHrBpm: null }]);
    expect(home.sets.map((s) => s.date)).toEqual(["2026-12-22"]);
    expect(home.muscleGroups).toEqual({ "Back Squat": "quads" });
    expect(home.scheduled).toEqual([{ date: "2026-12-22", workoutName: "Legs" }]);
    expect(home.goals).toEqual([{ weekStart: "2026-12-21", goal: 5 }]);
  });

  it("gives this week's Kickoff targets and rocks, muscle bands and deep work so far, for the focus list", async () => {
    const app = testApp(now);
    const plan = emptyPlan("2026-12-20", { liftingSessions: 4, cardioSessions: 2, deepWorkBlocks: 10 });
    await app.put("/api/v1/weeks/2026-12-20/plan", plan);
    await app.put("/api/v1/weeks/2026-12-13/plan", emptyPlan("2026-12-13", { liftingSessions: 9, cardioSessions: 0, deepWorkBlocks: 0 }));
    await app.put("/api/v1/lifts/targets/quads", { minSets: 12, maxSets: 18 });
    await app.put("/api/v1/checkin/2026-12-21", { deepWorkBlocks: 2 });
    await app.put("/api/v1/checkin/2026-12-23", { deepWorkBlocks: 1 });
    await app.put("/api/v1/checkin/2026-12-19", { deepWorkBlocks: 5 }); // last week

    const home = await view(app);
    expect(home.plan).toEqual({ targets: plan.targets, bigRocks: plan.bigRocks });
    expect(home.muscleTargets.quads).toEqual({ minSets: 12, maxSets: 18 });
    expect(home.deepWorkBlocksThisWeek).toBe(3);
  });

  it("picks today in the owner's time zone", async () => {
    const lateWednesday = new Date("2026-12-23T23:30:00Z");
    expect((await view(testApp(lateWednesday, { OWNER_TIME_ZONE: "Asia/Tokyo" }))).today).toBe("2026-12-24");
  });

  it("refuses to run with a bad time zone setting", async () => {
    const response = await testApp(now, { OWNER_TIME_ZONE: "Mars/Base" }).get("/api/v1/home");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Server setting OWNER_TIME_ZONE is not a valid time zone" });
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/home")).status).toBe(401);
  });
});
