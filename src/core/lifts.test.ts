import { describe, expect, it } from "vitest";
import {
  bulkEfficiency,
  DEFAULT_TARGET_BANDS,
  e1rmHistory,
  epleyKg,
  guessMuscleGroup,
  muscleStatus,
  perBodyweight,
  sessionsOf,
  topExercises,
  workingSetsByMuscle,
  type LiftSet,
} from "./lifts";

let nextSet = 1;
function set(
  date: string,
  exerciseName: string,
  weightKg: number | null,
  reps: number | null,
  fields: Partial<LiftSet> = {},
): LiftSet {
  return {
    date,
    workoutName: "Push A",
    exerciseName,
    setNumber: nextSet++,
    setType: "WORKING",
    weightKg,
    reps,
    rpe: 8,
    ...fields,
  };
}

describe("epleyKg", () => {
  it("uses weight × (1 + reps / 30)", () => {
    expect(epleyKg(100, 5)).toBeCloseTo(116.67, 2);
  });

  it("returns the weight itself for a single", () => {
    expect(epleyKg(120, 1)).toBe(120);
  });

  it("has no estimate without weight or reps", () => {
    expect(epleyKg(null, 5)).toBeNull();
    expect(epleyKg(100, 0)).toBeNull();
    expect(epleyKg(100, null)).toBeNull();
  });
});

describe("e1rmHistory", () => {
  it("keeps each day's best working set and marks personal records", () => {
    const sets = [
      set("2026-12-01", "Bench press", 80, 5),
      set("2026-12-01", "Bench press", 85, 2),
      set("2026-12-01", "Bench press", 100, 5, { setType: "WARMUP" }),
      set("2026-12-04", "Bench press", 80, 4),
      set("2026-12-08", "Bench press", 85, 5),
      set("2026-12-08", "Squat", 140, 5),
    ];
    const history = e1rmHistory(sets, "Bench press");
    expect(
      history.map((point) => [
        point.date,
        Math.round(point.e1rmKg),
        point.isPr,
      ]),
    ).toEqual([
      ["2026-12-01", 93, true],
      ["2026-12-04", 91, false],
      ["2026-12-08", 99, true],
    ]);
    expect(history[0]?.topSet).toEqual({ weightKg: 80, reps: 5, rpe: 8 });
  });

  it("is empty for an exercise with no usable sets", () => {
    expect(
      e1rmHistory([set("2026-12-01", "Pull-up", null, 8)], "Pull-up"),
    ).toEqual([]);
  });
});

describe("perBodyweight", () => {
  it("divides by the median weight of the 7 days up to that day", () => {
    const points = e1rmHistory([set("2026-12-10", "Squat", 100, 1)], "Squat");
    const weights = [
      { date: "2026-12-03", bodyweightKg: 80 }, // older than 7 days
      { date: "2026-12-05", bodyweightKg: 70 },
      { date: "2026-12-08", bodyweightKg: 71 },
      { date: "2026-12-10", bodyweightKg: 72 },
    ];
    expect(perBodyweight(points, weights)[0]?.value).toBeCloseTo(100 / 71, 5);
  });

  it("leaves a day without recent weigh-ins missing", () => {
    const points = e1rmHistory([set("2026-12-10", "Squat", 100, 1)], "Squat");
    expect(perBodyweight(points, [])[0]?.value).toBeNull();
  });
});

describe("topExercises", () => {
  it("ranks exercises by working sets", () => {
    const sets = [
      set("d", "A", 1, 1),
      set("d", "B", 1, 1),
      set("d", "B", 1, 1),
      set("d", "C", 1, 1, { setType: "WARMUP" }),
    ];
    expect(topExercises(sets, 6)).toEqual(["B", "A"]);
  });
});

describe("guessMuscleGroup", () => {
  it("guesses common exercise names and gives up on unknown ones", () => {
    expect(guessMuscleGroup("Incline DB Press")).toBe("chest");
    expect(guessMuscleGroup("Weighted Pull-Up")).toBe("back");
    expect(guessMuscleGroup("Barbell Squat")).toBe("quads");
    expect(guessMuscleGroup("RDL")).toBe("hamstrings");
    expect(guessMuscleGroup("Lateral raise")).toBe("delts");
    expect(guessMuscleGroup("Hammer curl")).toBe("biceps");
    expect(guessMuscleGroup("Triceps pushdown")).toBe("triceps");
    expect(guessMuscleGroup("Hanging leg raise")).toBe("core");
    expect(guessMuscleGroup("Zercher thing")).toBeNull();
  });
});

describe("workingSetsByMuscle", () => {
  const groups = { "Bench press": "chest", Squat: "quads" } as const;

  it("counts working sets at RPE 7 or more in the last 7 days", () => {
    const sets = [
      set("2026-12-21", "Bench press", 80, 5),
      set("2026-12-15", "Bench press", 80, 5), // first day of the 7
      set("2026-12-14", "Bench press", 80, 5), // too old
      set("2026-12-21", "Bench press", 80, 5, { rpe: 6 }),
      set("2026-12-21", "Bench press", 60, 5, { setType: "WARMUP" }),
      set("2026-12-21", "Squat", 100, 5, { rpe: null }),
      set("2026-12-21", "Mystery move", 10, 5),
    ];
    const result = workingSetsByMuscle(sets, groups, "2026-12-21");
    expect(result.setsByGroup.chest).toBe(2);
    expect(result.setsByGroup.quads).toBe(0);
    expect(result.setsWithoutRpe).toBe(1);
    expect(result.unmappedExercises).toEqual(["Mystery move"]);
  });
});

describe("muscleStatus", () => {
  it("is under, in or over the band", () => {
    expect(muscleStatus(9, { minSets: 10, maxSets: 20 })).toBe("under");
    expect(muscleStatus(10, { minSets: 10, maxSets: 20 })).toBe("in");
    expect(muscleStatus(20, { minSets: 10, maxSets: 20 })).toBe("in");
    expect(muscleStatus(21, { minSets: 10, maxSets: 20 })).toBe("over");
  });

  it("has a default band for every group", () => {
    expect(Object.keys(DEFAULT_TARGET_BANDS)).toHaveLength(8);
  });
});

describe("bulkEfficiency", () => {
  it("indexes weekly strength and body weight to 100 at the first week", () => {
    const sets = [
      set("2026-12-01", "Squat", 100, 1),
      set("2026-12-08", "Squat", 110, 1),
    ];
    const weights = [
      { date: "2026-12-01", bodyweightKg: 70 },
      { date: "2026-12-08", bodyweightKg: 70.7 },
    ];
    expect(bulkEfficiency(sets, ["Squat"], weights)).toEqual([
      { weekStart: "2026-11-30", strengthIndex: 100, bodyweightIndex: 100 },
      { weekStart: "2026-12-07", strengthIndex: 110, bodyweightIndex: 101 },
    ]);
  });

  it("is empty without anchor lifts", () => {
    expect(bulkEfficiency([], [], [])).toEqual([]);
  });
});

describe("sessionsOf", () => {
  it("groups sets by day and workout, newest first, with working sets, average RPE and records", () => {
    const sets = [
      set("2026-12-01", "Bench press", 80, 5, { rpe: 7 }),
      set("2026-12-01", "Bench press", 60, 5, { setType: "WARMUP", rpe: null }),
      set("2026-12-08", "Bench press", 85, 5, {
        rpe: 9,
        workoutName: "Push B",
      }),
      set("2026-12-08", "Bench press", 80, 5, {
        rpe: null,
        workoutName: "Push B",
      }),
    ];
    const [latest, first] = sessionsOf(sets);
    expect(latest).toMatchObject({
      date: "2026-12-08",
      workoutName: "Push B",
      workingSets: 2,
      avgRpe: 9,
      prs: 1,
    });
    expect(first).toMatchObject({
      date: "2026-12-01",
      workingSets: 1,
      avgRpe: 7,
      prs: 1,
    });
    expect(first?.sets).toHaveLength(2);
  });
});
