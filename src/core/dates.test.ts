import { describe, expect, it } from "vitest";
import { addDays, isDateKey, weekStartOf, isValidTimeZone, isoWeekOf, localDateKey, localHour, weekdayOf } from "./dates";

describe("localDateKey", () => {
  it("gives the owner's local day, not the UTC day", () => {
    const instant = new Date("2026-12-21T23:30:00Z");
    expect(localDateKey(instant, "Asia/Jerusalem")).toBe("2026-12-22");
  });

  it("gives the previous local day west of UTC", () => {
    const instant = new Date("2026-12-21T03:00:00Z");
    expect(localDateKey(instant, "America/New_York")).toBe("2026-12-20");
  });

  it("stays on the right day across a daylight saving change", () => {
    // Clocks in New York jump from 02:00 to 03:00 on 2026-03-08.
    const justAfterChange = new Date("2026-03-08T07:30:00Z");
    expect(localDateKey(justAfterChange, "America/New_York")).toBe("2026-03-08");
  });

  it("rejects an unknown time zone", () => {
    expect(() => localDateKey(new Date("2026-12-21T12:00:00Z"), "Mars/Base")).toThrow(RangeError);
  });
});

describe("weekdayOf", () => {
  it("names the weekday of a date key", () => {
    expect(weekdayOf("2026-12-21")).toBe("monday");
    expect(weekdayOf("2026-12-27")).toBe("sunday");
  });

  it("rejects a malformed date key", () => {
    expect(() => weekdayOf("21/12/2026")).toThrow(RangeError);
  });
});

describe("isValidTimeZone", () => {
  it("accepts IANA names and UTC", () => {
    expect(isValidTimeZone("Asia/Jerusalem")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
  });

  it("rejects unknown and empty names", () => {
    expect(isValidTimeZone("Mars/Base")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });
});

describe("isoWeekOf", () => {
  it("numbers weeks from the week holding the first Thursday", () => {
    expect(isoWeekOf("2026-12-21")).toBe(52);
    expect(isoWeekOf("2026-01-01")).toBe(1);
  });

  it("puts early January days in the previous year's last week when needed", () => {
    expect(isoWeekOf("2027-01-01")).toBe(53);
    expect(isoWeekOf("2027-01-04")).toBe(1);
  });

  it("puts late December days in week 1 of next year when needed", () => {
    expect(isoWeekOf("2025-12-29")).toBe(1);
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts calendar days across a daylight saving change", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  });
});

describe("isDateKey", () => {
  it("accepts real days only", () => {
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2026-13-01")).toBe(false);
    expect(isDateKey("today")).toBe(false);
  });
});

describe("weekStartOf", () => {
  it("starts weeks on Sunday: same day for a Sunday, the Sunday before for a Saturday", () => {
    expect(weekStartOf("2026-12-20")).toBe("2026-12-20");
    expect(weekStartOf("2026-12-21")).toBe("2026-12-20");
    expect(weekStartOf("2026-12-26")).toBe("2026-12-20");
  });

  it("crosses a year end", () => {
    expect(weekStartOf("2027-01-01")).toBe("2026-12-27");
  });
});

describe("localHour", () => {
  it("gives the hour in the owner's time zone, across daylight saving", () => {
    expect(localHour(new Date("2026-12-24T06:30:00Z"), "Asia/Jerusalem")).toBe(8);
    expect(localHour(new Date("2026-07-01T05:30:00Z"), "Asia/Jerusalem")).toBe(8);
    expect(localHour(new Date("2026-12-24T23:30:00Z"), "UTC")).toBe(23);
    expect(localHour(new Date("2026-12-24T00:10:00Z"), "UTC")).toBe(0);
  });
});
