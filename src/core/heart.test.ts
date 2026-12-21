import { describe, expect, it } from "vitest";
import {
  aerobicMilestones,
  daysBelowBand,
  decouplingPct,
  efficiencyFactor,
  efficiencyTrend,
  hrvRecovery,
  impossibleReasons,
  isSteadyRun,
  swimPaceSecPer100m,
  weeklyIntensity,
  type CardioSession,
} from "./heart";

function run(overrides: Partial<CardioSession> = {}): CardioSession {
  return {
    activityId: "1",
    date: "2026-12-01",
    sport: "RUN",
    durationSec: 40 * 60,
    distanceM: 8000,
    avgHrBpm: 140,
    zone12Sec: 38 * 60,
    zone3Sec: 2 * 60,
    zone45Sec: 0,
    efficiencyFactor: 1.43,
    decouplingPct: 3,
    tags: [],
    ...overrides,
  };
}

describe("efficiencyFactor", () => {
  it("is metres per minute per heartbeat", () => {
    // 8000 m in 40 min = 200 m/min, at 140 bpm.
    expect(efficiencyFactor(8000, 2400, 140)).toBeCloseTo(1.4286, 3);
  });
  it("is missing without heart rate, distance or time", () => {
    expect(efficiencyFactor(8000, 2400, null)).toBeNull();
    expect(efficiencyFactor(null, 2400, 140)).toBeNull();
    expect(efficiencyFactor(8000, 0, 140)).toBeNull();
  });
});

describe("decouplingPct", () => {
  it("compares the first half with the second half by time", () => {
    const laps = [
      { durationSec: 600, distanceM: 2000, avgHrBpm: 140 },
      { durationSec: 600, distanceM: 2000, avgHrBpm: 140 },
      { durationSec: 600, distanceM: 2000, avgHrBpm: 147 },
      { durationSec: 600, distanceM: 2000, avgHrBpm: 147 },
    ];
    // Same pace, heart rate 5% higher in the second half.
    expect(decouplingPct(laps)).toBeCloseTo(4.8, 1);
  });
  it("splits a lap that crosses the halfway point", () => {
    const laps = [
      { durationSec: 900, distanceM: 3000, avgHrBpm: 140 },
      { durationSec: 300, distanceM: 1000, avgHrBpm: 140 },
    ];
    expect(decouplingPct(laps)).toBeCloseTo(0, 5);
  });
  it("is missing with one lap or a lap without heart rate", () => {
    expect(
      decouplingPct([{ durationSec: 1800, distanceM: 6000, avgHrBpm: 140 }]),
    ).toBeNull();
    expect(
      decouplingPct([
        { durationSec: 900, distanceM: 3000, avgHrBpm: null },
        { durationSec: 900, distanceM: 3000, avgHrBpm: 140 },
      ]),
    ).toBeNull();
  });
});

describe("isSteadyRun", () => {
  it("needs a run over the minimum time, mostly in zones 1 and 2", () => {
    expect(isSteadyRun(run(), 25 * 60)).toBe(true);
    expect(
      isSteadyRun(run({ durationSec: 20 * 60, zone12Sec: 20 * 60 }), 25 * 60),
    ).toBe(false);
    expect(
      isSteadyRun(run({ zone12Sec: 20 * 60, zone3Sec: 20 * 60 }), 25 * 60),
    ).toBe(false);
    expect(isSteadyRun(run({ sport: "SWIM" }), 25 * 60)).toBe(false);
  });
  it("is not steady when zone time is missing", () => {
    expect(isSteadyRun(run({ zone12Sec: null }), 25 * 60)).toBe(false);
  });
});

describe("impossibleReasons", () => {
  it("passes a normal run and swim", () => {
    expect(impossibleReasons(run())).toEqual([]);
    expect(
      impossibleReasons(
        run({
          sport: "SWIM",
          durationSec: 1800,
          distanceM: 1500,
          avgHrBpm: 130,
        }),
      ),
    ).toEqual([]);
  });
  it("flags heart rates and speeds no person can hold", () => {
    expect(impossibleReasons(run({ avgHrBpm: 260 }))).toContain(
      "Average heart rate 260 bpm",
    );
    expect(impossibleReasons(run({ distanceM: 40000 }))).toContain(
      "Pace 1:00 per km",
    );
    expect(
      impossibleReasons(
        run({ sport: "SWIM", durationSec: 300, distanceM: 1000 }),
      ),
    ).toContain("Pace 0:30 per 100 m");
  });
});

describe("efficiencyTrend", () => {
  it("averages the steady runs of the previous 4 weeks at each run", () => {
    const sessions = [
      run({ activityId: "a", date: "2026-11-01", efficiencyFactor: 1.2 }),
      run({ activityId: "b", date: "2026-11-15", efficiencyFactor: 1.4 }),
      run({ activityId: "c", date: "2026-12-10", efficiencyFactor: 1.6 }),
      run({
        activityId: "d",
        date: "2026-12-11",
        efficiencyFactor: 2,
        durationSec: 10 * 60,
        zone12Sec: 10 * 60,
      }),
    ];
    const points = efficiencyTrend(sessions);
    expect(points.map((p) => p.activityId)).toEqual(["a", "b", "c"]);
    expect(points.map((p) => p.trend)).toEqual([1.2, 1.3, 1.5]);
  });
});

describe("weeklyIntensity", () => {
  it("adds easy, middle and hard minutes per Monday week and gives the easy share", () => {
    const weeks = weeklyIntensity([
      run({
        date: "2026-11-30",
        zone12Sec: 3600,
        zone3Sec: 600,
        zone45Sec: 300,
      }),
      run({
        activityId: "2",
        date: "2026-12-02",
        zone12Sec: 1800,
        zone3Sec: 0,
        zone45Sec: 0,
      }),
      run({
        activityId: "3",
        date: "2026-12-07",
        zone12Sec: 600,
        zone3Sec: 600,
        zone45Sec: 600,
      }),
    ]);
    expect(weeks).toEqual([
      {
        weekStart: "2026-11-30",
        easyMin: 90,
        middleMin: 10,
        hardMin: 5,
        easySharePct: 85.7,
      },
      {
        weekStart: "2026-12-07",
        easyMin: 10,
        middleMin: 10,
        hardMin: 10,
        easySharePct: 33.3,
      },
    ]);
  });
  it("skips sessions without zone data", () => {
    expect(
      weeklyIntensity([
        run({ zone12Sec: null, zone3Sec: null, zone45Sec: null }),
      ]),
    ).toEqual([]);
  });
});

describe("hrvRecovery", () => {
  const days = Array.from({ length: 40 }, (_, i) => {
    const date = `2026-11-${String(i + 1).padStart(2, "0")}`;
    return { date, hrvMs: 60, restingHrBpm: 50 };
  }).filter((d) => d.date <= "2026-11-30");

  it("gives a 7-day rolling HRV and a ±7% band around the 30-day baseline", () => {
    const points = hrvRecovery(days, "2026-11-30", 30);
    const last = points.at(-1);
    expect(last).toMatchObject({
      date: "2026-11-30",
      hrv7dMs: 60,
      bandLowMs: 55.8,
      bandHighMs: 64.2,
      restingHrBpm: 50,
    });
    expect(points).toHaveLength(30);
  });

  it("leaves the band missing while there are too few readings", () => {
    const points = hrvRecovery(days.slice(0, 5), "2026-11-05", 5);
    expect(points.at(-1)?.bandLowMs).toBeNull();
    expect(points.at(-1)?.hrv7dMs).toBe(60);
  });
});

describe("swimPaceSecPer100m", () => {
  it("is seconds per 100 m, or missing without distance", () => {
    expect(swimPaceSecPer100m(1800, 1000)).toBe(180);
    expect(swimPaceSecPer100m(1800, null)).toBeNull();
  });
});

describe("aerobicMilestones", () => {
  it("finds the longest run and swim and the minutes per month", () => {
    const result = aerobicMilestones([
      run({
        activityId: "a",
        date: "2026-11-02",
        distanceM: 10000,
        durationSec: 3000,
      }),
      run({
        activityId: "b",
        date: "2026-12-02",
        distanceM: 15000,
        durationSec: 4800,
      }),
      run({
        activityId: "c",
        date: "2026-12-05",
        sport: "SWIM",
        distanceM: 2000,
        durationSec: 2400,
      }),
    ]);
    expect(result.longestRun).toEqual({ date: "2026-12-02", distanceM: 15000 });
    expect(result.longestSwim).toEqual({ date: "2026-12-05", distanceM: 2000 });
    expect(result.monthlyMinutes).toEqual([
      { month: "2026-11", minutes: 50 },
      { month: "2026-12", minutes: 120 },
    ]);
  });
  it("is empty with no sessions", () => {
    expect(aerobicMilestones([])).toEqual({
      longestRun: null,
      longestSwim: null,
      monthlyMinutes: [],
    });
  });
});

describe("daysBelowBand", () => {
  const point = (date: string, hrv7dMs: number | null) => ({
    date,
    hrvMs: null,
    hrv7dMs,
    bandLowMs: 50,
    bandHighMs: 60,
    restingHrBpm: null,
    restingHrBaselineBpm: null,
  });
  it("flags 2 or more days in a row under the band, not a single day", () => {
    const streaks = daysBelowBand([
      point("2026-12-01", 48),
      point("2026-12-02", 55),
      point("2026-12-03", 49),
      point("2026-12-04", 47),
      point("2026-12-05", 46),
    ]);
    expect(streaks).toEqual([["2026-12-03", "2026-12-04", "2026-12-05"]]);
  });
  it("does not count missing days as low", () => {
    expect(
      daysBelowBand([point("2026-12-01", null), point("2026-12-02", null)]),
    ).toEqual([]);
  });
});
