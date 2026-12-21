import { describe, expect, it } from "vitest";
import { workoutForDay, type WeeklyPlan } from "./plan";

const plan: WeeklyPlan = {
  monday: {
    name: "Upper body",
    exercises: [{ name: "Bench press", sets: 3, reps: 8, weightKg: 60 }],
  },
  wednesday: { name: "Easy run", exercises: [] },
};

describe("workoutForDay", () => {
  it("returns the workout planned for that weekday", () => {
    expect(workoutForDay(plan, "2026-12-21")?.name).toBe("Upper body");
  });

  it("returns null on a day with nothing planned", () => {
    expect(workoutForDay(plan, "2026-12-22")).toBeNull();
  });

  it("returns null for an empty plan", () => {
    expect(workoutForDay({}, "2026-12-21")).toBeNull();
  });
});
