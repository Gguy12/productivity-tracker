import { describe, expect, it } from "vitest";
import { recurringReasons, suggestWorkouts, withMissed } from "./week-coach";
import type { Miss } from "./week";

const miss = (reason: Miss["reason"], date = "2026-12-22", workoutName = "Legs"): Miss => ({ date, workoutName, reason, note: "" });

describe("suggestWorkouts", () => {
  it("aims one above the usual recent week, building back to the goal", () => {
    expect(suggestWorkouts([5, 3, 2, 2, 2, 4, 1, 1], 5)).toEqual({ workouts: 3, why: "Last 4 weeks: 2, 4, 1, 1. Aim one above your usual, building back to 5." });
  });

  it("never suggests more than the goal", () => {
    expect(suggestWorkouts([5, 5, 5, 5], 5)).toEqual({ workouts: 5, why: "Last 4 weeks: 5, 5, 5, 5. You're at your goal of 5; keep it." });
  });

  it("suggests at least one after empty weeks", () => {
    expect(suggestWorkouts([0, 0, 0], 4)?.workouts).toBe(1);
  });

  it("works without a goal", () => {
    expect(suggestWorkouts([3, 3], null)).toEqual({ workouts: 4, why: "Last 2 weeks: 3, 3. Aim one above your usual." });
  });

  it("gives no suggestion with fewer than 2 known weeks, instead of guessing", () => {
    expect(suggestWorkouts([null, null, null, 3], 5)).toBeNull();
    expect(suggestWorkouts([], 5)).toBeNull();
  });
});

describe("recurringReasons", () => {
  it("lists reasons given 2 or more times, most common first", () => {
    const misses = [miss("tired"), miss("work"), miss("tired"), miss("work"), miss("tired"), miss("travel"), miss(null), miss(null)];
    expect(recurringReasons(misses)).toEqual([{ reason: "tired", count: 3 }, { reason: "work", count: 2 }]);
  });

  it("is empty with no misses", () => {
    expect(recurringReasons([])).toEqual([]);
  });
});

describe("withMissed", () => {
  it("keeps answers already given and adds newly missed workouts unanswered, by date", () => {
    const answered = miss("work", "2026-12-23", "Pull");
    expect(withMissed([answered], [{ date: "2026-12-22", workoutName: "Legs" }, { date: "2026-12-23", workoutName: "Pull" }])).toEqual([
      { date: "2026-12-22", workoutName: "Legs", reason: null, note: "" },
      answered,
    ]);
  });
});
