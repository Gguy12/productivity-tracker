import { describe, expect, it } from "vitest";
import { trainingEvents, weekBoard, type BoardInput } from "./week-board";

// Thursday 2026-12-24, 08:00 in Jerusalem (UTC+2). The week runs Sunday 2026-12-20 to Saturday 2026-12-26.
const input: BoardInput = {
  weekStart: "2026-12-20",
  today: "2026-12-24",
  now: new Date("2026-12-24T06:00:00Z"),
  timeZone: "Asia/Jerusalem",
  scheduled: [
    { date: "2026-12-21", workoutName: "Push" },
    { date: "2026-12-22", workoutName: "Legs" },
    { date: "2026-12-24", workoutName: "Pull" },
    { date: "2026-12-26", workoutName: "Legs" },
    { date: "2026-12-27", workoutName: "Next week" },
  ],
  liftSessions: [
    { date: "2026-12-21", workoutName: "Push" },
    { date: "2026-12-23", workoutName: "Arms" },
  ],
  cardio: [{ date: "2026-12-23", sport: "RUN", durationSec: 1800 }],
  events: [
    { id: "e1", title: "Standup", startUtc: "2026-12-24T07:00:00Z", endUtc: "2026-12-24T08:00:00Z", fromApp: false },
    { id: "e2", title: "Legs", startUtc: "2026-12-26T06:00:00Z", endUtc: "2026-12-26T07:15:00Z", fromApp: true },
    // 23:30 on Saturday in Jerusalem is still Saturday, though it is past midnight nowhere else that matters.
    { id: "e3", title: "Late call", startUtc: "2026-12-26T21:30:00Z", endUtc: "2026-12-26T22:00:00Z", fromApp: false },
  ],
  calendarConnected: true,
  templates: new Map([["Pull", [{ name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }] }]]]),
  workoutTimes: {},
};

const day = (date: string) => {
  const found = weekBoard(input).find((d) => d.date === date);
  if (!found) throw new Error(`no day ${date}`);
  return found;
};

describe("weekBoard", () => {
  it("gives the 7 days of the week, Sunday first, and marks today", () => {
    const days = weekBoard(input);
    expect(days.map((d) => d.date)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]);
    expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual(["2026-12-24"]);
  });

  it("marks each planned workout done, missed or still planned", () => {
    expect(day("2026-12-21").planned).toEqual([{ workoutName: "Push", status: "done", exercises: [] }]);
    expect(day("2026-12-22").planned).toEqual([{ workoutName: "Legs", status: "missed", exercises: [] }]);
    expect(day("2026-12-24").planned).toEqual([{ workoutName: "Pull", status: "planned", exercises: [{ name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }] }] }]);
  });

  it("lists what LiftTrack plans for each workout, and nothing when it hasn't shared it", () => {
    expect(day("2026-12-24").planned[0]?.exercises).toEqual([{ name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }] }]);
    expect(day("2026-12-22").planned[0]?.exercises).toEqual([]);
  });

  it("shows what was done without a plan", () => {
    expect(day("2026-12-23").unplannedLifts).toEqual(["Arms"]);
    expect(day("2026-12-23").cardio).toEqual([{ sport: "RUN", durationMin: 30 }]);
  });

  it("puts calendar events on their local day", () => {
    expect(day("2026-12-24").events.map((e) => e.id)).toEqual(["e1"]);
    expect(day("2026-12-26").events.map((e) => e.id)).toEqual(["e2", "e3"]);
  });

  it("offers a free calendar slot for a planned workout today or later that isn't in the calendar", () => {
    // 08:00 local is now; the standup is 09:00 to 10:00, with 15 minutes kept clear around it.
    expect(day("2026-12-24").slots).toEqual([
      { kind: "lift", title: "Pull", date: "2026-12-24", startUtc: "2026-12-24T08:30:00.000Z", endUtc: "2026-12-24T09:45:00.000Z" },
    ]);
  });

  it("offers the owner's usual time for a workout instead of the first free one", () => {
    expect(weekBoard({ ...input, workoutTimes: { Pull: 18 * 60 } }).find((d) => d.date === "2026-12-24")?.slots[0]?.startUtc).toBe("2026-12-24T16:00:00.000Z");
  });

  it("offers no slot without a connected calendar to add it to", () => {
    expect(weekBoard({ ...input, events: [], calendarConnected: false }).flatMap((d) => d.slots)).toEqual([]);
  });

  it("offers no slot for a workout already in the calendar, or one in the past", () => {
    expect(day("2026-12-26").slots).toEqual([]);
    expect(day("2026-12-22").slots).toEqual([]);
  });
});

describe("trainingEvents", () => {
  it("keeps what the app added and events named like a planned workout, and drops the rest of the calendar", () => {
    const at = { startUtc: "2026-12-24T09:00:00Z", endUtc: "2026-12-24T10:00:00Z" };
    const events = [
      { id: "1", title: "Standup", fromApp: false, ...at },
      { id: "2", title: " pull ", fromApp: false, ...at },
      { id: "3", title: "Lift", fromApp: true, ...at },
    ];
    expect(trainingEvents({ events, planned: day("2026-12-24").planned }).map((e) => e.id)).toEqual(["2", "3"]);
    expect(trainingEvents({ events, planned: [] }).map((e) => e.id)).toEqual(["3"]);
  });
});
