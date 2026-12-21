import { describe, expect, it } from "vitest";
import { overviewViewSchema } from "../core/overview-view";
import { testApp } from "./testing/test-app";

const now = new Date("2026-12-24T09:00:00Z");

async function view(app: ReturnType<typeof testApp>) {
  const response = await app.get("/api/v1/overview");
  expect(response.status).toBe(200);
  return overviewViewSchema.parse(await response.json());
}

describe("GET /api/v1/overview", () => {
  it("is empty with no data yet", async () => {
    expect(await view(testApp(now))).toEqual({
      today: "2026-12-24",
      days: [],
      sets: [],
      sessions: [],
      muscleGroups: {},
      plan: null,
    });
  });

  it("returns this week's plan, recent days and lifts with their muscle groups", async () => {
    const app = testApp(now);
    await app.put("/api/v1/checkin/2026-12-23", { deepWorkBlocks: 2 });
    await app.post(
      "/api/v1/lifts/import",
      "date,exercise_name,reps,weight\n2026-12-22,Back Squat,5,100\n2026-01-01,Back Squat,5,90",
      "text/csv",
    );
    const plan = await (
      await app.get("/api/v1/weeks/2026-12-21/plan")
    ).json<{ plan: unknown }>();
    await app.put("/api/v1/weeks/2026-12-21/plan", plan.plan);

    const overview = await view(app);
    expect(overview.days).toEqual([
      expect.objectContaining({ date: "2026-12-23", deepWorkBlocks: 2 }),
    ]);
    expect(overview.sets.map((s) => s.date)).toEqual(["2026-12-22"]);
    expect(overview.muscleGroups).toEqual({ "Back Squat": "quads" });
    expect(overview.plan?.weekStart).toBe("2026-12-21");
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/overview")).status).toBe(401);
  });
});
