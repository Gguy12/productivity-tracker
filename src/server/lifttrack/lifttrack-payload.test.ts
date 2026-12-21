import { describe, expect, it } from "vitest";
import { readActivityList, readSchedule, readScheduledTemplates, readSession, readWeekGoal, readWeightUnit, readWorkoutTemplate } from "./lifttrack-payload";

// Made-up answers in the shape LiftTrack's MCP tools returned on 2026-12-21.
const activities = {
  totals: [],
  activities: [
    { activity_id: "501", kind: "strength", name: "Pull", started_at: "2026-12-07T22:40:06.000Z", minutes: 63, working_sets: 20 },
    { activity_id: "502", kind: "run", name: "Easy run", started_at: "2026-12-08T05:00:00.000Z", minutes: 30 },
  ],
};

const pullDetail = {
  activity_id: "501",
  kind: "strength",
  name: "Pull",
  started_at: "2026-12-07T22:40:06.000Z",
  minutes: 63,
  exercises: [
    {
      name: "Barbell Row",
      sets: [
        { set_type: "WARMUP", target_type: "REPS", reps: 10, weight: 40 },
        { set_type: "WORKING", target_type: "REPS", reps: 6, weight: 70 },
        { set_type: "WORKING", target_type: "REPS", reps: 7, weight: 70 },
      ],
      target_sets: [
        { set_type: "WORKING", target_type: "REPS", reps: 6, weight: 65 },
        { set_type: "WORKING", target_type: "REPS", reps: 8, weight: 65 },
      ],
    },
    { name: "Plank", sets: [{ set_type: "WORKING", target_type: "TIME", seconds: 60 }], target_sets: [] },
  ],
};

describe("LiftTrack payload", () => {
  it("lists strength sessions and leaves runs to Garmin", () => {
    expect(readActivityList(activities)).toEqual([
      { activityId: "501", workoutName: "Pull", startedAtUtc: "2026-12-07T22:40:06.000Z", durationMin: 63 },
    ]);
  });

  it("turns a session into done and planned sets, dated in the owner's time zone", () => {
    const session = readSession(pullDetail, "Asia/Jerusalem", "kg");
    expect(session.date).toBe("2026-12-08");
    expect(session.sets).toEqual([
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Barbell Row", setNumber: 1, setType: "WARMUP", weightKg: 40, reps: 10, rpe: null },
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Barbell Row", setNumber: 2, setType: "WORKING", weightKg: 70, reps: 6, rpe: null },
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Barbell Row", setNumber: 3, setType: "WORKING", weightKg: 70, reps: 7, rpe: null },
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Plank", setNumber: 1, setType: "WORKING", weightKg: null, reps: null, rpe: null },
    ]);
    expect(session.targets).toEqual([
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Barbell Row", setNumber: 1, weightKg: 65, reps: 6 },
      { date: "2026-12-08", workoutName: "Pull", exerciseName: "Barbell Row", setNumber: 2, weightKg: 65, reps: 8 },
    ]);
  });

  it("converts pounds to kilograms", () => {
    const session = readSession(pullDetail, "UTC", "lb");
    expect(session.sets[1]?.weightKg).toBeCloseTo(31.75, 2);
  });

  it("reads the weight unit and refuses one it doesn't know", () => {
    expect(readWeightUnit({ units: "KILOGRAM" })).toBe("kg");
    expect(readWeightUnit({ units: "POUND" })).toBe("lb");
    expect(() => readWeightUnit({ units: "STONE" })).toThrow();
  });

  it("reads scheduled workouts, one per name and day", () => {
    const schedule = {
      scheduled: [
        { date: "2026-12-21", workout_names: ["Pull"], type: "routine" },
        { date: "2026-12-22", workout_names: ["Legs", "Core"], type: "routine" },
        { date: "2026-12-23", workout_names: [], type: "endurance" },
      ],
    };
    expect(readSchedule(schedule)).toEqual([
      { date: "2026-12-21", workoutName: "Pull" },
      { date: "2026-12-22", workoutName: "Legs" },
      { date: "2026-12-22", workoutName: "Core" },
    ]);
  });

  it("lists each saved workout behind the schedule once", () => {
    const schedule = {
      scheduled: [
        { date: "2026-12-21", workout_names: ["Pull"], workout_ids: ["w-pull"], type: "routine" },
        { date: "2026-12-28", workout_names: ["Pull"], workout_ids: ["w-pull"], type: "routine" },
        { date: "2026-12-23", workout_names: ["Easy run"], workout_ids: [], type: "endurance" },
        { date: "2026-12-24", workout_names: [], type: "trainer" },
      ],
    };
    expect(readScheduledTemplates(schedule)).toEqual([{ workoutId: "w-pull", workoutName: "Pull" }]);
  });

  it("reads a workout's planned sets, with a 0-rep target as no target and pounds as kg", () => {
    const detail = {
      workouts: [
        {
          workout_id: "w-pull",
          name: "Pull",
          exercises: [
            { name: "Pull-up", target: "reps", load: "weight", working_rest_seconds: 120, working_sets: [{ reps: 8, weight: 10 }, { reps: 0, weight: 10 }] },
            { name: "Plank", target: "time", load: "bodyweight" },
          ],
        },
      ],
    };
    expect(readWorkoutTemplate(detail, "kg")).toEqual({
      workoutName: "Pull",
      exercises: [
        { name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }, { reps: null, weightKg: 10 }] },
        { name: "Plank", sets: [] },
      ],
    });
    expect(readWorkoutTemplate(detail, "lb")?.exercises[0]?.sets[0]?.weightKg).toBe(4.5);
    expect(readWorkoutTemplate({ workouts: [] }, "kg")).toBeNull();
  });

  it("reads the weekly workout goal", () => {
    expect(readWeekGoal({ week: { start: "2026-12-21" }, workouts: { completed: 0, goal: 5 } })).toEqual({ weekStart: "2026-12-21", goal: 5 });
  });

  it("refuses an answer in a changed format instead of guessing", () => {
    expect(() => readSession({ ...pullDetail, started_at: "yesterday" }, "UTC", "kg")).toThrow();
  });
});
