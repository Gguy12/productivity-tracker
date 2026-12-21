import { describe, expect, it } from "vitest";
import type { CardioSession } from "./heart";
import type { LiftSet } from "./lifts";
import {
  aerobicEngine,
  consistency,
  deepWork,
  hybridLoad,
  lastDays,
  leanBulk,
  rollingMedianWeightKg,
  strengthVelocity,
} from "./overview";
import { emptyPlan, withRock, type DayLog } from "./week";

// 2026-12-21 is a Monday; 2026-12-24 a Thursday.
const THURSDAY = "2026-12-24";

function day(date: string, overrides: Partial<DayLog> = {}): DayLog {
  return {
    date,
    morningProtocolDone: null,
    fuelTargetHit: null,
    deepWorkBlocks: null,
    bodyweightKg: null,
    hrvMs: null,
    ...overrides,
  };
}

function set(
  date: string,
  exerciseName: string,
  weightKg: number,
  rpe: number | null = 8,
  setNumber = 1,
): LiftSet {
  return {
    date,
    workoutName: "A",
    exerciseName,
    setNumber,
    setType: "WORKING",
    weightKg,
    reps: 5,
    rpe,
  };
}

function run(
  date: string,
  overrides: Partial<CardioSession> = {},
): CardioSession {
  return {
    activityId: date,
    date,
    sport: "RUN",
    durationSec: 2400,
    distanceM: 8000,
    avgHrBpm: 140,
    zone12Sec: 2400,
    zone3Sec: 0,
    zone45Sec: 0,
    efficiencyFactor: 1.4,
    decouplingPct: 2,
    tags: [],
    ...overrides,
  };
}

describe("rollingMedianWeightKg", () => {
  it("takes the median of the 7 days up to the date, so one odd weigh-in doesn't move it", () => {
    const days = [
      day("2026-12-18", { bodyweightKg: 70 }),
      day("2026-12-19", { bodyweightKg: 75 }),
      day("2026-12-20", { bodyweightKg: 70.4 }),
    ];
    expect(rollingMedianWeightKg(days, "2026-12-20")).toBe(70.4);
  });
  it("is missing with fewer than 3 weigh-ins", () => {
    expect(
      rollingMedianWeightKg(
        [day("2026-12-20", { bodyweightKg: 70 })],
        "2026-12-20",
      ),
    ).toBeNull();
  });
});

describe("leanBulk", () => {
  it("gives the 14-day weight change and calorie days this week", () => {
    const days = [
      ...["2026-12-08", "2026-12-09", "2026-12-10"].map((d) =>
        day(d, { bodyweightKg: 70 }),
      ),
      ...["2026-12-22", "2026-12-23", "2026-12-24"].map((d) =>
        day(d, { bodyweightKg: 70.6, fuelTargetHit: d !== "2026-12-23" }),
      ),
    ];
    const card = leanBulk(days, THURSDAY);
    expect(card.lag).toEqual({ value: 70.6, change: 0.6, target: null });
    expect(card.lead).toEqual({ done: 2, target: 4 });
    expect(card.spark).toHaveLength(14);
  });
  it("leaves the change missing without weigh-ins two weeks ago", () => {
    expect(leanBulk([], THURSDAY).lag).toEqual({
      value: null,
      change: null,
      target: null,
    });
  });
});

describe("strengthVelocity", () => {
  it("averages the 4-week change in estimated 1RM and counts lifting days this week against the plan", () => {
    const sets = [
      set("2026-11-24", "Squat", 100),
      set("2026-12-22", "Squat", 105),
      set("2026-11-24", "Bench", 80),
      set("2026-12-23", "Bench", 80),
    ];
    const card = strengthVelocity(sets, THURSDAY, emptyPlan("2026-12-21"));
    expect(card.lag.value).toBe(2.5);
    expect(card.lead).toEqual({ done: 2, target: 3 });
  });
  it("is missing without lifts four weeks ago, and has no target without a plan", () => {
    const card = strengthVelocity(
      [set("2026-12-22", "Squat", 100)],
      THURSDAY,
      null,
    );
    expect(card.lag.value).toBeNull();
    expect(card.lead.target).toBeNull();
  });
});

describe("aerobicEngine", () => {
  it("compares this week's Zone 2 minutes with the average of the 4 weeks before", () => {
    const sessions = [
      run("2026-11-25"),
      run("2026-12-02"),
      run("2026-12-09"),
      run("2026-12-16"),
      run("2026-12-22", { zone12Sec: 1800 }),
    ];
    const card = aerobicEngine(sessions, THURSDAY);
    expect(card.lead).toEqual({ done: 30, target: 40 });
    expect(card.lag.value).toBe(1.4);
  });
  it("is empty with no runs", () => {
    expect(aerobicEngine([], THURSDAY)).toMatchObject({
      lag: { value: null },
      lead: { done: 0, target: null },
    });
  });
});

describe("deepWork", () => {
  it("adds this week's blocks against the plan, and counts big rocks done", () => {
    const plan = withRock(emptyPlan("2026-12-21"), 0, { done: true });
    const days = [
      day("2026-12-20", { deepWorkBlocks: 9 }),
      day("2026-12-22", { deepWorkBlocks: 2 }),
      day("2026-12-23", { deepWorkBlocks: 1 }),
    ];
    const card = deepWork(days, THURSDAY, plan);
    expect(card.lag).toEqual({ value: 3, change: null, target: 5 });
    expect(card.lead).toEqual({ done: 1, target: 3 });
  });
});

describe("hybridLoad", () => {
  const groupOf = { Squat: "quads", "Leg curl": "hamstrings" } as const;
  const heavyLegs = [1, 2, 3, 4]
    .map((n) => set("2026-12-22", "Squat", 100, 8, n))
    .concat([1, 2].map((n) => set("2026-12-22", "Leg curl", 40, 7, n)));

  it("marks a run the day after heavy legs", () => {
    const load = hybridLoad(
      heavyLegs,
      [run("2026-12-23")],
      groupOf,
      [],
      THURSDAY,
    );
    expect(load.days.find((d) => d.date === "2026-12-22")).toMatchObject({
      hardSets: 6,
      cardioMin: 0,
      runAfterHeavyLegs: false,
    });
    expect(load.days.find((d) => d.date === "2026-12-23")).toMatchObject({
      hardSets: 0,
      cardioMin: 40,
      runAfterHeavyLegs: true,
    });
  });
  it("does not mark a run after light legs or sets below RPE 7", () => {
    const light = heavyLegs.map((s) => ({ ...s, rpe: 6 }));
    expect(
      hybridLoad(light, [run("2026-12-23")], groupOf, [], THURSDAY).days.some(
        (d) => d.runAfterHeavyLegs,
      ),
    ).toBe(false);
  });
  it("covers 14 days with the HRV band", () => {
    const load = hybridLoad([], [], {}, [], THURSDAY);
    expect(load.days).toHaveLength(14);
    expect(load.hrv).toHaveLength(14);
    expect(load.days[0]?.date).toBe("2026-12-11");
  });
});

describe("consistency", () => {
  it("lays out 12 Monday weeks and counts done days without streaks", () => {
    const weeks = consistency(
      "morning",
      [],
      [],
      [
        day("2026-12-22", { morningProtocolDone: true }),
        day("2026-12-23", { morningProtocolDone: false }),
      ],
      THURSDAY,
    );
    expect(weeks).toHaveLength(12);
    expect(weeks[0]?.weekStart).toBe("2026-10-05");
    const last = weeks.at(-1);
    expect(last?.days.map((d) => d.done)).toEqual([null, true, false, null]);
    expect(last?.doneCount).toBe(1);
  });
  it("counts a lifting or cardio day from the data, with nothing logged otherwise", () => {
    const lifts = consistency(
      "lifts",
      [set("2026-12-21", "Squat", 100)],
      [],
      [],
      THURSDAY,
    ).at(-1);
    expect(lifts?.days.map((d) => d.done)).toEqual([true, null, null, null]);
    const cardio = consistency(
      "cardio",
      [],
      [run("2026-12-24")],
      [],
      THURSDAY,
    ).at(-1);
    expect(cardio?.doneCount).toBe(1);
  });
});

describe("lastDays", () => {
  it("crosses a month end", () => {
    expect(lastDays("2026-12-01", 2)).toEqual(["2026-11-30", "2026-12-01"]);
  });
});
