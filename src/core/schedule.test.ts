import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE, garminSyncDue, liftTrackDue, refreshDue, scheduleSchema } from "./schedule";

const at = (iso: string) => new Date(iso);

describe("liftTrackDue", () => {
  it("pulls on the hours that divide by the chosen gap, in the owner's local time", () => {
    expect(liftTrackDue(0, 3)).toBe(true);
    expect(liftTrackDue(9, 3)).toBe(true);
    expect(liftTrackDue(10, 3)).toBe(false);
    expect(liftTrackDue(10, 1)).toBe(true);
    expect(liftTrackDue(23, 24)).toBe(false);
  });
});

describe("garminSyncDue", () => {
  it("is due when the last sync is at least the chosen gap ago, with 10 minutes to spare for a late clock", () => {
    expect(garminSyncDue("2026-12-24T08:00:00Z", at("2026-12-24T09:55:00Z"), 2)).toBe(true);
    expect(garminSyncDue("2026-12-24T08:00:00Z", at("2026-12-24T09:40:00Z"), 2)).toBe(false);
  });

  it("is due when Garmin never synced", () => {
    expect(garminSyncDue(null, at("2026-12-24T09:00:00Z"), 6)).toBe(true);
  });
});

describe("refreshDue", () => {
  it("refreshes on opening the app unless LiftTrack was pulled in the last 15 minutes", () => {
    expect(refreshDue("2026-12-24T09:00:00Z", at("2026-12-24T09:14:00Z"))).toBe(false);
    expect(refreshDue("2026-12-24T09:00:00Z", at("2026-12-24T09:15:00Z"))).toBe(true);
    expect(refreshDue(null, at("2026-12-24T09:00:00Z"))).toBe(true);
  });
});

describe("scheduleSchema", () => {
  it("accepts the defaults", () => {
    expect(scheduleSchema.parse(DEFAULT_SCHEDULE)).toEqual(DEFAULT_SCHEDULE);
  });

  it("refuses a gap that isn't offered and an hour outside the day", () => {
    expect(scheduleSchema.safeParse({ ...DEFAULT_SCHEDULE, liftTrackEveryHours: 5 }).success).toBe(false);
    const times = { ...DEFAULT_SCHEDULE.reminderTimes, "weigh-in": { hour: 24 } };
    expect(scheduleSchema.safeParse({ ...DEFAULT_SCHEDULE, reminderTimes: times }).success).toBe(false);
  });

  it("refuses a weekly reminder without its day", () => {
    const times = { ...DEFAULT_SCHEDULE.reminderTimes, "week-end": { hour: 14 } };
    expect(scheduleSchema.safeParse({ ...DEFAULT_SCHEDULE, reminderTimes: times }).success).toBe(false);
  });
});
