import { describe, expect, it } from "vitest";
import { formatAge, formatSetsAndLoad, formatSleep } from "./format";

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

describe("formatSleep", () => {
  it("shows hours and minutes", () => {
    expect(formatSleep(7 * 3600 + 5 * 60)).toBe("7 h 5 min");
    expect(formatSleep(0)).toBe("0 h 0 min");
  });
});

describe("formatSetsAndLoad", () => {
  it("shows the load in kg, or body weight when there is none", () => {
    expect(
      formatSetsAndLoad({ name: "Squat", sets: 5, reps: 5, weightKg: 82.5 }),
    ).toBe("5 × 5 at 82.5 kg");
    expect(
      formatSetsAndLoad({ name: "Dip", sets: 3, reps: 10, weightKg: null }),
    ).toBe("3 × 10, body weight");
  });
});
