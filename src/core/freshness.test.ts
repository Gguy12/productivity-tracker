import { describe, expect, it } from "vitest";
import { isOutOfDate } from "./freshness";

const now = new Date("2026-12-21T12:00:00Z");
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3600_000);

describe("isOutOfDate", () => {
  it("treats data synced within the limit as fresh", () => {
    expect(isOutOfDate(hoursAgo(23), now, 24 * 3600)).toBe(false);
  });

  it("treats data synced exactly at the limit as fresh", () => {
    expect(isOutOfDate(hoursAgo(24), now, 24 * 3600)).toBe(false);
  });

  it("treats data older than the limit as out of date", () => {
    expect(isOutOfDate(hoursAgo(25), now, 24 * 3600)).toBe(true);
  });

  it("treats a sync time in the future as fresh rather than negative age", () => {
    expect(isOutOfDate(hoursAgo(-1), now, 24 * 3600)).toBe(false);
  });
});
