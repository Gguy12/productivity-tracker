import { describe, expect, it } from "vitest";
import { garminPayloadSchema, readGarminPayload } from "./garmin-payload";

// Made-up responses in the shape Garmin's Personal API returned on the first live test (2026-12-21).
// Laps are lap messages from the activity's FIT file, as Garmin's FIT SDK names them.
const steadyRun = {
  summary: {
    activityId: 9001,
    activityType: { typeKey: "running" },
    startTimeGMT: "2026-12-01 22:30:00",
    duration: 2400.4,
    distance: 8000,
    averageHR: 140.2,
    hrTimeInZone_1: 600,
    hrTimeInZone_2: 1680,
    hrTimeInZone_3: 120,
    hrTimeInZone_4: null,
    hrTimeInZone_5: null,
  },
  laps: [
    { totalTimerTime: 1200, totalDistance: 4000, avgHeartRate: 138 },
    { totalTimerTime: 1200, totalDistance: 4000, avgHeartRate: 142 },
  ],
};

function read(payload: unknown, timeZone = "UTC") {
  return readGarminPayload(garminPayloadSchema.parse(payload), timeZone);
}

describe("readGarminPayload", () => {
  it("joins resting HR, sleep and HRV into one day each", () => {
    const result = read({
      dailySummaries: [{ calendarDate: "2026-12-01", heartRate: { minValue: 45, maxValue: 160, restingValue: 48 } }],
      sleep: [{ calendarDate: "2026-12-01", sleepTimeSeconds: 27000, deepSleepSeconds: 5400 }],
      hrv: [{ calendarDate: "2026-12-01", lastNightAvg: 62 }],
    });
    expect(result.days).toEqual([{ date: "2026-12-01", restingHrBpm: 48, sleepDurationSec: 27000, hrvMs: 62 }]);
    expect(result.skipped).toEqual([]);
  });

  it("keeps a missing reading as missing", () => {
    const result = read({ hrv: [{ calendarDate: "2026-12-02", lastNightAvg: null }] });
    expect(result.days).toEqual([{ date: "2026-12-02", hrvMs: null }]);
  });

  it("turns a run into a session with zones, efficiency and drift", () => {
    const [session] = read({ activities: [steadyRun] }).sessions;
    expect(session).toMatchObject({
      activityId: "9001",
      sport: "RUN",
      durationSec: 2400,
      avgHrBpm: 140,
      zone12Sec: 2280,
      zone3Sec: 120,
      zone45Sec: 0,
      tags: [],
    });
    expect(session?.efficiencyFactor).toBeCloseTo(1.427, 2);
    expect(session?.decouplingPct).toBeCloseTo(2.8, 1);
  });

  it("dates an activity by the owner's time zone, not UTC", () => {
    expect(read({ activities: [steadyRun] }, "Asia/Jerusalem").sessions[0]?.date).toBe("2026-12-02");
  });

  it("tags a swim with drill lengths and gives it no running numbers", () => {
    const swim = {
      summary: { activityId: "77", activityType: { typeKey: "lap_swimming" }, startTimeGMT: "2026-12-03 06:00:00", duration: 1800, distance: 1500 },
      laps: [{ totalTimerTime: 600, totalDistance: 500, swimStroke: "freestyle" }, { totalTimerTime: 300, totalDistance: 100, swimStroke: "drill" }],
    };
    const [session] = read({ activities: [swim] }).sessions;
    expect(session).toMatchObject({ sport: "SWIM", tags: ["drill"], efficiencyFactor: null, decouplingPct: null, zone12Sec: null });
  });

  it("counts other sports without storing them", () => {
    const ride = { summary: { ...steadyRun.summary, activityId: 5, activityType: { typeKey: "road_biking" } }, laps: [] };
    const result = read({ activities: [ride] });
    expect(result.sessions).toEqual([]);
    expect(result.otherSports).toBe(1);
  });

  it("reports items in a changed format instead of guessing", () => {
    const result = read({
      dailySummaries: [{ date: "2026-12-01", heartRate: { restingValue: 48 } }],
      activities: [{ summary: { ...steadyRun.summary, duration: "40 min" }, laps: [] }],
    });
    expect(result.days).toEqual([]);
    expect(result.sessions).toEqual([]);
    expect(result.skipped).toEqual([
      { kind: "daily summary", reason: expect.stringContaining("calendarDate") as string },
      { kind: "activity", reason: expect.stringContaining("duration") as string },
    ]);
  });

  it("keeps a day whose summary has no heart rate block, with resting HR missing", () => {
    const result = read({ dailySummaries: [{ calendarDate: "2026-12-04", movement: { steps: { value: 9000 } } }] });
    expect(result.days).toEqual([{ date: "2026-12-04", restingHrBpm: null }]);
  });

  it("reports a sleep entry with no date instead of guessing its day", () => {
    const result = read({ sleep: [{ napTimeSeconds: 0 }] });
    expect(result.days).toEqual([]);
    expect(result.skipped).toEqual([{ kind: "sleep", reason: expect.stringContaining("calendarDate") as string }]);
  });
});
