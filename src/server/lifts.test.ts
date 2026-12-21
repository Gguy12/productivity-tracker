import { describe, expect, it } from "vitest";
import { liftsViewSchema } from "../core/lifts-view";
import { testApp } from "./testing/test-app";

const now = new Date("2026-12-21T09:00:00Z");
const CSV = [
  "date,workout_name,exercise_name,set_type,reps,weight,unit,rpe",
  "2026-12-01,Push A,Bench Press,working,5,80,kg,8",
  "2026-12-01,Push A,Bench Press,working,5,80,kg,8",
  "2026-12-18,Legs,Mystery Move,working,10,20,kg,7",
  "not-a-date,Legs,Squat,working,5,100,kg,8",
].join("\n");

function importCsv(app: ReturnType<typeof testApp>, csv = CSV) {
  return app.post("/api/v1/lifts/import", csv, "text/csv");
}

async function view(app: ReturnType<typeof testApp>, query = "") {
  return liftsViewSchema.parse(
    await (await app.get(`/api/v1/lifts${query}`)).json(),
  );
}

describe("POST /api/v1/lifts/import", () => {
  it("imports the good rows and reports the bad ones", async () => {
    const app = testApp(now);
    const response = await importCsv(app);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      imported: 3,
      errorCount: 1,
      errors: [{ line: 5, message: "date is not a real day" }],
    });
    expect((await view(app)).sets).toHaveLength(3);
  });

  it("is safe to repeat: the same file twice stores each set once", async () => {
    const app = testApp(now);
    await importCsv(app);
    await importCsv(app);
    expect((await view(app)).sets).toHaveLength(3);
  });

  it("refuses a file without the needed columns", async () => {
    const response = await importCsv(testApp(now), "a,b\n1,2");
    expect(response.status).toBe(400);
  });

  it("requires login", async () => {
    expect(
      (
        await testApp(now).anonymous("/api/v1/lifts/import", {
          method: "POST",
          body: CSV,
        })
      ).status,
    ).toBe(401);
  });
});

describe("GET /api/v1/lifts", () => {
  it("returns sets since a date, body weights, groups (guessed or chosen) and target bands", async () => {
    const app = testApp(now);
    await importCsv(app);
    await app.env.DB.prepare(
      "INSERT INTO daily_logs (date, bodyweight_kg, updated_at_utc) VALUES ('2026-12-10', 70.5, 'x')",
    ).run();
    const result = await view(app, "?since=2026-12-10");
    expect(result.today).toBe("2026-12-21");
    expect(result.sets.map((s) => s.exerciseName)).toEqual(["Mystery Move"]);
    expect(result.bodyweights).toEqual([
      { date: "2026-12-10", bodyweightKg: 70.5 },
    ]);
    expect(result.muscleGroups).toEqual([
      { exerciseName: "Mystery Move", muscleGroup: null, guessed: true },
    ]);
    expect(result.targets.chest).toEqual({ minSets: 10, maxSets: 20 });
  });

  it("refuses a since that isn't a date", async () => {
    expect(
      (await testApp(now).get("/api/v1/lifts?since=yesterday")).status,
    ).toBe(400);
  });
});

describe("owner settings", () => {
  it("saves an exercise's muscle group", async () => {
    const app = testApp(now);
    await importCsv(app);
    expect(
      (
        await app.put("/api/v1/lifts/muscle-groups/Mystery%20Move", {
          muscleGroup: "core",
        })
      ).status,
    ).toBe(204);
    expect((await view(app)).muscleGroups).toContainEqual({
      exerciseName: "Mystery Move",
      muscleGroup: "core",
      guessed: false,
    });
  });

  it("saves a target band and refuses an upside-down one", async () => {
    const app = testApp(now);
    expect(
      (
        await app.put("/api/v1/lifts/targets/chest", {
          minSets: 12,
          maxSets: 16,
        })
      ).status,
    ).toBe(204);
    expect((await view(app)).targets.chest).toEqual({
      minSets: 12,
      maxSets: 16,
    });
    expect(
      (
        await app.put("/api/v1/lifts/targets/chest", {
          minSets: 16,
          maxSets: 12,
        })
      ).status,
    ).toBe(400);
    expect(
      (await app.put("/api/v1/lifts/targets/neck", { minSets: 1, maxSets: 2 }))
        .status,
    ).toBe(400);
  });
});
