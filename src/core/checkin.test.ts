import { describe, expect, it } from "vitest";
import { applyPatch, EMPTY_CHECK_IN } from "./checkin";

describe("applyPatch", () => {
  it("changes only the fields in the patch", () => {
    const before = { ...EMPTY_CHECK_IN, feel: 3, deepWorkBlocks: 1 };
    expect(applyPatch(before, { deepWorkBlocks: 2 })).toEqual({
      ...before,
      deepWorkBlocks: 2,
    });
  });

  it("clears a field set to null", () => {
    expect(
      applyPatch(
        { ...EMPTY_CHECK_IN, fuelTargetHit: true },
        { fuelTargetHit: null },
      ).fuelTargetHit,
    ).toBeNull();
  });

  it("leaves everything alone for an empty patch", () => {
    expect(applyPatch(EMPTY_CHECK_IN, {})).toEqual(EMPTY_CHECK_IN);
  });
});
