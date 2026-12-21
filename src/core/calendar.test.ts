import { describe, expect, it } from "vitest";
import { clashingEvents, describeSlot, suggestWorkouts, workoutSlot, zonedTimeToUtc, type ScheduleInput } from "./calendar";

describe("zonedTimeToUtc", () => {
  it("turns a local time into UTC", () => {
    expect(zonedTimeToUtc("2026-12-22", 7 * 60, "Asia/Jerusalem").toISOString()).toBe("2026-12-22T05:00:00.000Z");
    expect(zonedTimeToUtc("2026-07-01", 7 * 60, "Asia/Jerusalem").toISOString()).toBe("2026-07-01T04:00:00.000Z");
  });
  it("handles the day clocks go forward", () => {
    // New York jumps from 02:00 to 03:00 on 2026-03-08; 07:00 that day is already daylight time.
    expect(zonedTimeToUtc("2026-03-08", 7 * 60, "America/New_York").toISOString()).toBe("2026-03-08T11:00:00.000Z");
  });
});

// Monday 2026-12-21, 08:00 UTC. In UTC so the times read plainly.
function input(overrides: Partial<ScheduleInput> = {}): ScheduleInput {
  return {
    now: new Date("2026-12-21T08:00:00Z"),
    today: "2026-12-21",
    timeZone: "UTC",
    targets: { liftingSessions: 3, cardioSessions: 2 },
    liftDates: [],
    cardioDates: [],
    busy: [],
    ...overrides,
  };
}

describe("suggestWorkouts", () => {
  it("fills what is left of the week's targets with lifts on non-consecutive days and cardio between", () => {
    const suggestions = suggestWorkouts(input());
    expect(suggestions.filter((s) => s.kind === "lift").map((s) => s.date)).toEqual(["2026-12-21", "2026-12-23", "2026-12-25"]);
    expect(suggestions.filter((s) => s.kind === "cardio").map((s) => s.date)).toEqual(["2026-12-22", "2026-12-24"]);
  });

  it("starts today only after now, at the first free half hour", () => {
    const [first] = suggestWorkouts(input());
    expect(first).toMatchObject({ kind: "lift", startUtc: "2026-12-21T08:00:00.000Z", endUtc: "2026-12-21T09:15:00.000Z" });
  });

  it("goes around busy times with a 15-minute buffer", () => {
    const busy = [{ startUtc: "2026-12-21T08:00:00Z", endUtc: "2026-12-21T17:00:00Z" }];
    const [first] = suggestWorkouts(input({ busy }));
    expect(first?.startUtc).toBe("2026-12-21T17:30:00.000Z");
  });

  it("subtracts sessions already done and keeps away from lifts already done", () => {
    const suggestions = suggestWorkouts(input({ liftDates: ["2026-12-21"], cardioDates: ["2026-12-21"], now: new Date("2026-12-21T20:00:00Z") }));
    expect(suggestions.filter((s) => s.kind === "lift").map((s) => s.date)).toEqual(["2026-12-23", "2026-12-25"]);
    expect(suggestions.filter((s) => s.kind === "cardio").map((s) => s.date)).toEqual(["2026-12-22"]);
  });

  it("suggests nothing once the week's targets are met", () => {
    expect(suggestWorkouts(input({ targets: { liftingSessions: 0, cardioSessions: 0 } }))).toEqual([]);
  });

  it("skips a day with no free slot long enough", () => {
    const busy = [{ startUtc: "2026-12-21T00:00:00Z", endUtc: "2026-12-22T00:00:00Z" }];
    const lifts = suggestWorkouts(input({ busy, targets: { liftingSessions: 1, cardioSessions: 0 } }));
    expect(lifts.map((s) => s.date)).toEqual(["2026-12-22"]);
  });

  it("never runs past Sunday", () => {
    const late = suggestWorkouts(input({ today: "2026-12-26", now: new Date("2026-12-26T08:00:00Z") }));
    expect(late.every((s) => s.date <= "2026-12-27")).toBe(true);
    expect(late.filter((s) => s.kind === "lift")).toHaveLength(1);
  });

  it("names each event plainly", () => {
    const [lift] = suggestWorkouts(input({ targets: { liftingSessions: 1, cardioSessions: 0 } }));
    expect(lift?.title).toBe("Lift");
  });
});

describe("describeSlot", () => {
  it("names the day and times in the owner's time zone", () => {
    expect(describeSlot({ startUtc: "2026-12-22T05:00:00.000Z", endUtc: "2026-12-22T06:15:00.000Z" }, "Asia/Jerusalem")).toBe("Tue, Dec 22, 07:00–08:15");
  });
});

describe("workoutSlot", () => {
  const dentist = { title: "Dentist", startUtc: "2026-12-22T16:00:00Z", endUtc: "2026-12-22T17:00:00Z" };
  const input = { now: new Date("2026-12-22T04:00:00Z"), timeZone: "Asia/Jerusalem", busy: [dentist] };

  it("uses the usual time when one is set, even over another event, and names the clash", () => {
    const slot = workoutSlot("2026-12-22", "lift", "Pull", 18 * 60 + 30, input);
    expect(slot).toEqual({ kind: "lift", title: "Pull", date: "2026-12-22", startUtc: "2026-12-22T16:30:00.000Z", endUtc: "2026-12-22T17:45:00.000Z" });
    expect(slot && clashingEvents(slot, [dentist]).map((e) => e.title)).toEqual(["Dentist"]);
  });

  it("takes the first free time without a usual time", () => {
    expect(workoutSlot("2026-12-22", "cardio", "Run", undefined, input)?.startUtc).toBe("2026-12-22T04:00:00.000Z");
  });

  it("counts touching events as no clash", () => {
    expect(clashingEvents({ startUtc: "2026-12-22T17:00:00Z", endUtc: "2026-12-22T18:00:00Z" }, input.busy)).toEqual([]);
  });
});
