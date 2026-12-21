import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER_SETTINGS, dueReminders, type ReminderState } from "./reminders";
import { DEFAULT_SCHEDULE } from "./schedule";

// 2026-12-24 is a Thursday, 2026-12-25 a Friday, 2026-12-27 a Sunday.
const NOTHING_DONE: ReminderState = { weighedInToday: false, missedYesterday: [], nextWeekLocked: false, weekReviewed: false };
const kinds = (list: { kind: string }[]) => list.map((r) => r.kind);

describe("dueReminders", () => {
  it("asks for a weigh-in from 8:00 until one is logged", () => {
    expect(kinds(dueReminders({ date: "2026-12-24", hour: 7 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE))).toEqual([]);
    expect(kinds(dueReminders({ date: "2026-12-24", hour: 8 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE))).toEqual(["weigh-in"]);
    expect(dueReminders({ date: "2026-12-24", hour: 8 }, DEFAULT_REMINDER_SETTINGS, [], { ...NOTHING_DONE, weighedInToday: true })).toEqual([]);
  });

  it("follows the times the owner picked", () => {
    const times = { ...DEFAULT_SCHEDULE.reminderTimes, "weigh-in": { hour: 6 }, "week-end": { hour: 10, weekday: "thursday" as const } };
    const state = { ...NOTHING_DONE };
    expect(kinds(dueReminders({ date: "2026-12-24", hour: 6 }, DEFAULT_REMINDER_SETTINGS, [], state, times))).toEqual(["weigh-in"]);
    expect(kinds(dueReminders({ date: "2026-12-24", hour: 10 }, DEFAULT_REMINDER_SETTINGS, ["weigh-in"], state, times))).toEqual(["week-end"]);
  });

  it("sends each reminder once a day", () => {
    expect(dueReminders({ date: "2026-12-24", hour: 12 }, DEFAULT_REMINDER_SETTINGS, ["weigh-in"], NOTHING_DONE)).toEqual([]);
  });

  it("leaves out a reminder that is switched off", () => {
    expect(dueReminders({ date: "2026-12-24", hour: 8 }, { ...DEFAULT_REMINDER_SETTINGS, "weigh-in": false }, [], NOTHING_DONE)).toEqual([]);
  });

  it("names yesterday's missed workout from 9:00, and links to Home to move it", () => {
    const [reminder] = dueReminders({ date: "2026-12-24", hour: 9 }, DEFAULT_REMINDER_SETTINGS, ["weigh-in"], { ...NOTHING_DONE, missedYesterday: ["Legs", "Arms"] });
    expect(reminder).toEqual({
      kind: "missed-workout",
      date: "2026-12-24",
      title: "Missed Legs and 1 more yesterday",
      body: "Move it to a free day this week, or do a shorter version.",
      url: "/#home",
    });
  });

  it("asks for Wrap-Up on Friday afternoon only, until it is saved", () => {
    const state = { ...NOTHING_DONE, weighedInToday: true };
    expect(kinds(dueReminders({ date: "2026-12-25", hour: 14 }, DEFAULT_REMINDER_SETTINGS, [], state))).toEqual(["week-end"]);
    expect(kinds(dueReminders({ date: "2026-12-24", hour: 14 }, DEFAULT_REMINDER_SETTINGS, [], state))).toEqual([]);
    expect(dueReminders({ date: "2026-12-25", hour: 14 }, DEFAULT_REMINDER_SETTINGS, [], { ...state, weekReviewed: true })).toEqual([]);
  });

  it("asks for Kickoff on Saturday evening, before the Sunday the week starts, until next week is locked", () => {
    const state = { ...NOTHING_DONE, weighedInToday: true };
    expect(kinds(dueReminders({ date: "2026-12-26", hour: 20 }, DEFAULT_REMINDER_SETTINGS, [], state))).toEqual(["week-start"]);
    expect(kinds(dueReminders({ date: "2026-12-26", hour: 19 }, DEFAULT_REMINDER_SETTINGS, [], state))).toEqual([]);
    expect(kinds(dueReminders({ date: "2026-12-27", hour: 20 }, DEFAULT_REMINDER_SETTINGS, [], state))).toEqual([]);
    expect(dueReminders({ date: "2026-12-26", hour: 20 }, DEFAULT_REMINDER_SETTINGS, [], { ...state, nextWeekLocked: true })).toEqual([]);
  });
});
