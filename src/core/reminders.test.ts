import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER_SETTINGS, dueReminders, type ReminderState } from "./reminders";
import { DEFAULT_SCHEDULE } from "./schedule";

// 2026-12-24 is a Thursday, 2026-12-25 a Friday, 2026-12-27 a Sunday.
const NOTHING_DONE: ReminderState = { weighedInToday: false, missedYesterday: [], moveAdvice: null, nextWeekLocked: false, weekReviewed: false };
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

  it("says where to move yesterday's missed workout", () => {
    const state = { ...NOTHING_DONE, weighedInToday: true, missedYesterday: ["Push"], moveAdvice: { kind: "swap" as const, workoutName: "Push", to: "2026-12-26", replaces: "Easy run" } };
    const [reminder] = dueReminders({ date: "2026-12-24", hour: 9 }, DEFAULT_REMINDER_SETTINGS, [], state);
    expect(reminder?.body).toBe("Do it Saturday instead of Easy run, so you keep 2 rest days.");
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

  describe("with a place instead of an hour", () => {
    const HOME = { label: "Home", lat: 32.08, lng: 34.78, fromHour: 0, toHour: 24 };
    const times = DEFAULT_SCHEDULE.reminderTimes;

    it("waits for arrival, whatever the hour", () => {
      const trigger = { places: { "weigh-in": HOME }, arrivedFor: null };
      expect(dueReminders({ date: "2026-12-24", hour: 12 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE, times, trigger)).toEqual([]);
    });

    it("comes on arriving, even before its hour", () => {
      const trigger = { places: { "weigh-in": HOME }, arrivedFor: "weigh-in" as const };
      expect(kinds(dueReminders({ date: "2026-12-24", hour: 6 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE, times, trigger))).toEqual(["weigh-in"]);
    });

    it("still comes once a day and only while it is needed", () => {
      const trigger = { places: { "weigh-in": HOME }, arrivedFor: "weigh-in" as const };
      expect(dueReminders({ date: "2026-12-24", hour: 6 }, DEFAULT_REMINDER_SETTINGS, ["weigh-in"], NOTHING_DONE, times, trigger)).toEqual([]);
      expect(dueReminders({ date: "2026-12-24", hour: 6 }, DEFAULT_REMINDER_SETTINGS, [], { ...NOTHING_DONE, weighedInToday: true }, times, trigger)).toEqual([]);
    });

    it("keeps a weekly reminder on its day", () => {
      const state = { ...NOTHING_DONE, weighedInToday: true };
      const trigger = { places: { "week-end": HOME }, arrivedFor: "week-end" as const };
      expect(kinds(dueReminders({ date: "2026-12-25", hour: 9 }, DEFAULT_REMINDER_SETTINGS, [], state, times, trigger))).toEqual(["week-end"]);
      expect(dueReminders({ date: "2026-12-24", hour: 9 }, DEFAULT_REMINDER_SETTINGS, [], state, times, trigger)).toEqual([]);
    });

    it("comes only within the place's hours", () => {
      const trigger = { places: { "weigh-in": { ...HOME, fromHour: 6, toHour: 10 } }, arrivedFor: "weigh-in" as const };
      expect(kinds(dueReminders({ date: "2026-12-24", hour: 7 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE, times, trigger))).toEqual(["weigh-in"]);
      expect(dueReminders({ date: "2026-12-24", hour: 18 }, DEFAULT_REMINDER_SETTINGS, [], NOTHING_DONE, times, trigger)).toEqual([]);
    });

    it("leaves the other reminders on their hours", () => {
      const trigger = { places: { "weigh-in": HOME }, arrivedFor: null };
      const state = { ...NOTHING_DONE, missedYesterday: ["Legs"] };
      expect(kinds(dueReminders({ date: "2026-12-24", hour: 9 }, DEFAULT_REMINDER_SETTINGS, [], state, times, trigger))).toEqual(["missed-workout"]);
    });
  });
});
