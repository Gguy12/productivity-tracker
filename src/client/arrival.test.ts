// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { newArrivals } from "./arrival";

afterEach(() => {
  localStorage.clear();
});

describe("newArrivals", () => {
  it("reports a place the first time it is reached today", () => {
    expect(newArrivals(["weigh-in"], "2026-12-24", localStorage)).toEqual(["weigh-in"]);
  });

  it("doesn't report the same place twice in a day", () => {
    newArrivals(["weigh-in"], "2026-12-24", localStorage);
    expect(newArrivals(["weigh-in", "missed-workout"], "2026-12-24", localStorage)).toEqual(["missed-workout"]);
  });

  it("reports it again the next day", () => {
    newArrivals(["weigh-in"], "2026-12-24", localStorage);
    expect(newArrivals(["weigh-in"], "2026-12-25", localStorage)).toEqual(["weigh-in"]);
  });
});
