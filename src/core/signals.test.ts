import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import type { CardioSession } from "./heart";
import type { LiftSet } from "./lifts";
import {
  consistencyWeeks,
  dataToCheck,
  freeDayThisWeek,
  groupSignals,
  judge,
  missedWorkouts,
  signals,
  thisWeek,
  trendWeeks,
  weightSignal,
  type DayReading,
  type Signal,
  type SignalInputs,
} from "./signals";

// 2026-12-24 is a Thursday. The last finished week starts Monday 2026-12-14.
const TODAY = "2026-12-24";
const WEEKS = trendWeeks(TODAY);

function set(date: string, overrides: Partial<LiftSet> = {}): LiftSet {
  return { date, workoutName: "Push", exerciseName: "Bench Press", setNumber: 1, setType: "WORKING", weightKg: 80, reps: 8, rpe: null, ...overrides };
}

function run(date: string, overrides: Partial<CardioSession> = {}): CardioSession {
  return {
    activityId: date,
    date,
    sport: "RUN",
    durationSec: 1800,
    distanceM: 5000,
    avgHrBpm: 140,
    zone12Sec: 1800,
    zone3Sec: 0,
    zone45Sec: 0,
    efficiencyFactor: null,
    decouplingPct: null,
    tags: [],
    ...overrides,
  };
}

const reading = (date: string, overrides: Partial<DayReading> = {}): DayReading => ({ date, bodyweightKg: null, hrvMs: null, restingHrBpm: null, ...overrides });

const inputs = (overrides: Partial<SignalInputs> = {}): SignalInputs => ({ today: TODAY, sets: [], sessions: [], days: [], scheduled: [], muscleGroups: {}, ...overrides });

/** One lift session on the Monday of each trend week, `perWeek[i]` sessions in week i (on consecutive days). */
function liftWeeks(perWeek: number[]): LiftSet[] {
  return perWeek.flatMap((n, w) => Array.from({ length: n }, (_, d) => set(addDays(WEEKS[w] ?? TODAY, d))));
}

const find = (all: Signal[], id: string) => {
  const signal = all.find((s) => s.id === id);
  if (!signal) throw new Error(`no signal ${id}`);
  return signal;
};

describe("trendWeeks", () => {
  it("gives the 12 finished weeks before this one, oldest first", () => {
    expect(WEEKS).toHaveLength(12);
    expect(WEEKS.at(-1)).toBe("2026-12-13");
    expect(WEEKS[0]).toBe("2026-09-27");
  });
});

describe("judge", () => {
  const base = { id: "x", label: "X", unit: "", goodWhen: "up" as const };
  const weeks = (values: (number | null)[]) => values.map((value, i) => ({ weekStart: WEEKS[i] ?? "", value }));

  it("calls a drop well below the usual range slipping, with the numbers", () => {
    const signal = judge({ ...base, weeks: weeks([null, null, null, null, 5, 4, 5, 5, 4, 5, 1, 2]) }, (n) => n.toFixed(1));
    expect(signal.verdict).toBe("slipping");
    expect(signal.recent).toBe(1.5);
    expect(signal.why).toMatch(/Last 2 weeks 1.5 a week, usual 4.7/);
  });

  it("calls a rise well above the usual range exceptional", () => {
    expect(judge({ ...base, weeks: weeks([null, null, null, null, 3, 3, 3, 3, 3, 3, 5, 5]) }, String).verdict).toBe("exceptional");
  });

  it("turns the good way round for things that should go down", () => {
    expect(judge({ ...base, goodWhen: "down", weeks: weeks([null, null, null, null, 3, 3, 3, 3, 3, 3, 5, 5]) }, String).verdict).toBe("slipping");
  });

  it("keeps a small wobble steady, even when the usual weeks are identical", () => {
    expect(judge({ ...base, weeks: weeks([null, null, null, null, 10, 10, 10, 10, 10, 10, 10.5, 9.5]) }, String).verdict).toBe("steady");
  });

  it("says not enough data with fewer than 3 usual weeks, instead of guessing", () => {
    const signal = judge({ ...base, weeks: weeks([null, null, null, null, null, null, null, null, 4, 5, 1, 1]) }, String);
    expect(signal.verdict).toBe("not-enough-data");
    expect(signal.baseline).toBeNull();
    expect(signal.why).toMatch(/Not enough data/);
  });

  it("skips missing weeks rather than counting them as zero", () => {
    const signal = judge({ ...base, weeks: weeks([null, null, null, null, 4, null, 4, null, 4, 4, 4, null]) }, String);
    expect(signal.verdict).toBe("steady");
    expect(signal.recent).toBe(4);
  });
});

describe("signals", () => {
  it("sees workouts per week falling from 5 to 1", () => {
    const all = signals(inputs({ sets: liftWeeks([5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 1, 1]) }));
    expect(find(all, "workouts").verdict).toBe("slipping");
    expect(find(all, "workouts").weeks.at(-1)?.value).toBe(1);
  });

  it("treats weeks before the first record as missing, so a new install isn't a slump", () => {
    const all = signals(inputs({ sets: liftWeeks([0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3]) }));
    expect(find(all, "workouts").weeks.slice(0, 9).every((w) => w.value === null)).toBe(true);
    expect(find(all, "workouts").verdict).toBe("not-enough-data");
  });

  it("counts a real zero week once data exists", () => {
    const all = signals(inputs({ sets: liftWeeks([3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 0, 0]) }));
    expect(find(all, "workouts").weeks.at(-1)?.value).toBe(0);
    expect(find(all, "workouts").verdict).toBe("slipping");
  });

  it("counts lift sessions by workout and day, and leaves warm-up only days out", () => {
    const sets = [set(WEEKS[11] ?? ""), set(WEEKS[11] ?? "", { setNumber: 2 }), set(addDays(WEEKS[11] ?? "", 1), { setType: "WARMUP" })];
    expect(find(signals(inputs({ sets })), "workouts").weeks.at(-1)?.value).toBe(1);
  });

  it("works out volume per lift session from working sets only", () => {
    const monday = WEEKS[11] ?? "";
    const sets = [set(monday), set(monday, { setNumber: 2 }), set(monday, { setType: "WARMUP", weightKg: 40 }), set(addDays(monday, 2))];
    // 3 working sets of 80 kg × 8 over 2 sessions.
    expect(find(signals(inputs({ sets })), "volume-per-session").weeks.at(-1)?.value).toBe(960);
  });

  it("counts sets per muscle group, and a never-trained group reads 0 once lifting has started", () => {
    const all = signals(inputs({ sets: liftWeeks([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]), muscleGroups: { "Bench Press": "chest" } }));
    expect(find(all, "sets-chest").weeks.at(-1)?.value).toBe(2);
    expect(find(all, "sets-quads").weeks.at(-1)?.value).toBe(0);
    expect(find(all, "sets-quads").label).toBe("Quads sets");
  });

  it("adds cardio minutes and leaves impossible sessions out", () => {
    const monday = WEEKS[11] ?? "";
    const sessions = [run(monday), run(addDays(monday, 1), { activityId: "glitch", avgHrBpm: 250 })];
    expect(find(signals(inputs({ sessions })), "cardio-minutes").weeks.at(-1)?.value).toBe(30);
  });

  it("counts missed workouts only from the day the schedule was first seen", () => {
    const monday = WEEKS[11] ?? "";
    const scheduled = [{ date: monday, workoutName: "Legs" }, { date: addDays(monday, 2), workoutName: "Push" }];
    const all = signals(inputs({ scheduled, sets: [set(addDays(monday, 2))] }));
    expect(find(all, "missed").weeks.at(-1)?.value).toBe(1);
    expect(find(all, "missed").weeks.at(-2)?.value).toBeNull();
  });

  it("averages resting heart rate per week, where lower is better", () => {
    const days = WEEKS.flatMap((w, i) => [reading(w, { restingHrBpm: i >= 10 ? 60 : 50 })]);
    const signal = find(signals(inputs({ days })), "resting-hr");
    expect(signal.goodWhen).toBe("down");
    expect(signal.verdict).toBe("slipping");
  });
});

describe("strength signals", () => {
  const benchWeeks = (kgByWeek: number[]) => kgByWeek.map((kg, i) => set(WEEKS[i] ?? "", { weightKg: kg, reps: 5 }));

  it("tracks the weekly best estimated 1RM of the most-trained lifts and calls a clear rise exceptional", () => {
    const all = signals(inputs({ sets: benchWeeks([80, 80, 80, 80, 80, 80, 80, 80, 80, 80, 90, 92]) }));
    const bench = find(all, "e1rm-Bench Press");
    expect(bench.label).toBe("Bench Press, estimated 1RM");
    expect(bench.weeks.at(-1)?.value).toBe(107.3);
    expect(bench.verdict).toBe("exceptional");
  });

  it("calls a drop in a lift slipping, and skips weeks it wasn't trained", () => {
    const sets = benchWeeks([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 85, 85]).filter((_, i) => i !== 5);
    const bench = find(signals(inputs({ sets })), "e1rm-Bench Press");
    expect(bench.weeks[5]?.value).toBeNull();
    expect(bench.verdict).toBe("slipping");
  });
});

describe("weightSignal", () => {
  const weighed = (kgByWeek: (number | null)[]) =>
    kgByWeek.flatMap((kg, i) => (kg === null ? [] : [reading(WEEKS[i] ?? "", { bodyweightKg: kg }), reading(addDays(WEEKS[i] ?? "", 3), { bodyweightKg: kg })]));

  it("calls losing weight on a bulk slipping", () => {
    const signal = weightSignal(weighed([...Array<null>(9).fill(null), 70, 69.8, 69.5]), WEEKS);
    expect(signal.verdict).toBe("slipping");
    expect(signal.why).toMatch(/Losing weight/);
  });

  it("calls gaining faster than a lean bulk slipping", () => {
    expect(weightSignal(weighed([...Array<null>(9).fill(null), 70, 71, 72]), WEEKS).why).toMatch(/faster than a lean bulk/);
  });

  it("calls weight that barely moves on a bulk slipping", () => {
    expect(weightSignal(weighed([...Array<null>(9).fill(null), 70, 70, 70.05]), WEEKS).why).toMatch(/Barely gaining/);
  });

  it("calls over 0.5% a week faster than a lean bulk", () => {
    // 70 to 71 kg in 2 weeks is 0.71% a week.
    expect(weightSignal(weighed([...Array<null>(9).fill(null), 70, 70.5, 71]), WEEKS).why).toMatch(/faster than a lean bulk/);
  });

  it("is steady at a lean-bulk pace", () => {
    expect(weightSignal(weighed([...Array<null>(9).fill(null), 70, 70.2, 70.4]), WEEKS).verdict).toBe("steady");
  });

  it("needs a weigh-in last week and 3 weeks ago", () => {
    expect(weightSignal(weighed([...Array<null>(10).fill(null), 70, null]), WEEKS).verdict).toBe("not-enough-data");
  });
});

describe("groupSignals", () => {
  const signal = (id: string, verdict: Signal["verdict"], severity: number): Signal => ({
    id, label: id, unit: "", goodWhen: "up", weeks: [], recent: null, baseline: null, verdict, severity, why: "",
  });

  it("shows the 3 worst slipping first and folds the rest in with the steady ones", () => {
    const groups = groupSignals([signal("a", "slipping", 1), signal("b", "slipping", 3), signal("c", "slipping", 2), signal("d", "slipping", 0.5), signal("e", "steady", 0)]);
    expect(groups.slipping.map((s) => s.id)).toEqual(["b", "c", "a"]);
    expect(groups.steady.map((s) => s.id)).toEqual(["d", "e"]);
  });

  it("keeps not-enough-data apart", () => {
    expect(groupSignals([signal("a", "not-enough-data", 0)]).notEnoughData).toHaveLength(1);
  });
});

describe("this week", () => {
  const weekStart = "2026-12-20";
  const scheduled = [
    { date: "2026-12-21", workoutName: "Push" },
    { date: "2026-12-22", workoutName: "Legs" },
    { date: "2026-12-24", workoutName: "Pull" },
    { date: "2026-12-26", workoutName: "Run" },
  ];

  it("counts done against the goal, lists misses and names the next workout", () => {
    const week = thisWeek(inputs({ scheduled, sets: [set("2026-12-21")], sessions: [run("2026-12-23")] }), [{ weekStart, goal: 5 }]);
    expect(week).toMatchObject({ weekStart, done: 2, goal: 5, daysLeft: 3, next: { date: TODAY, workoutName: "Pull" } });
    expect(week.missed).toEqual([{ date: "2026-12-22", workoutName: "Legs" }]);
  });

  it("warns not to miss twice when last week was under its goal", () => {
    const goals = [{ weekStart: "2026-12-13", goal: 4 }, { weekStart, goal: 4 }];
    expect(thisWeek(inputs({ sets: [set("2026-12-15")] }), goals).lastWeek).toEqual({ done: 1, goal: 4 });
    expect(thisWeek(inputs(), [{ weekStart, goal: 4 }]).lastWeek).toEqual({ done: 0, goal: null });
  });

  it("leaves the goal missing when LiftTrack gave none", () => {
    expect(thisWeek(inputs(), []).goal).toBeNull();
  });

  it("finds the first free day from today to Saturday, the last day of the week", () => {
    expect(freeDayThisWeek(scheduled, TODAY)).toBe("2026-12-25");
    expect(freeDayThisWeek([...scheduled, { date: "2026-12-25", workoutName: "X" }, { date: "2026-12-27", workoutName: "Y" }], TODAY)).toBeNull();
  });

  it("missedWorkouts ignores today, which isn't over", () => {
    expect(missedWorkouts([{ date: TODAY, workoutName: "Pull" }], [], TODAY)).toEqual([]);
  });
});

describe("consistencyWeeks", () => {
  it("pairs each finished week's workouts with its goal, missing where unknown", () => {
    const weeks = consistencyWeeks(inputs({ sets: liftWeeks([...Array<number>(11).fill(0), 2]) }), [{ weekStart: "2026-12-13", goal: 5 }]);
    expect(weeks).toHaveLength(12);
    expect(weeks.at(-1)).toEqual({ weekStart: "2026-12-13", done: 2, goal: 5 });
    expect(weeks[0]?.goal).toBeNull();
  });
});

describe("dataToCheck", () => {
  it("flags a Zone 2 run at a racing pace", () => {
    // 5 km in 18 minutes is 3:36 per km.
    expect(dataToCheck([run("2026-12-14", { durationSec: 1080 })], TODAY)).toEqual([
      { date: "2026-12-14", what: "Run", reasons: ["Pace 3:36 per km with the heart rate in Zone 2"] },
    ]);
  });

  it("leaves a fast run with a hard heart rate alone", () => {
    expect(dataToCheck([run("2026-12-14", { durationSec: 1080, zone12Sec: 0, zone45Sec: 1080 })], TODAY)).toEqual([]);
  });

  it("flags sessions the heart rules call impossible", () => {
    expect(dataToCheck([run("2026-12-14", { avgHrBpm: 250 })], TODAY)[0]?.reasons).toContain("Average heart rate 250 bpm");
  });
});
