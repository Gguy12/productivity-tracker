import { describe, expect, it } from "vitest";
import { formatAge, formatShortDay, formatWeekday } from "./format";

describe("formatAge", () => {
  it("counts minutes under an hour, in the singular for one", () => {
    expect(formatAge(60)).toBe("1 minute ago");
    expect(formatAge(59 * 60)).toBe("59 minutes ago");
  });

  it("switches to hours, then days", () => {
    expect(formatAge(3600)).toBe("1 hour ago");
    expect(formatAge(47 * 3600)).toBe("1 day ago");
  });

  it("shows a sync time in the future as 0 minutes rather than a negative age", () => {
    expect(formatAge(-120)).toBe("0 minutes ago");
  });
});

describe("short day labels", () => {
  it("names the owner's day as written, without shifting it by the device's time zone", () => {
    expect(formatShortDay("2026-12-14")).toBe("Dec 14");
    expect(formatWeekday("2026-12-22")).toBe("Tue, Dec 22");
  });
});
