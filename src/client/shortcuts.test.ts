// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { shortcutHash } from "./shortcuts";

const press = (key: string, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  target: document.body,
  ...extra,
});

describe("keyboard shortcuts", () => {
  it("jumps to the tab with that number", () => {
    expect(shortcutHash(press("1"))).toBe("#home");
    expect(shortcutHash(press("2"))).toBe("#trends");
    expect(shortcutHash(press("3"))).toBe("#week");
    expect(shortcutHash(press("4"))).toBe("#productivity");
  });

  it("opens the check-in on C, either case", () => {
    expect(shortcutHash(press("c"))).toBe("#checkin");
    expect(shortcutHash(press("C"))).toBe("#checkin");
  });

  it("ignores numbers without a tab and other keys", () => {
    expect(shortcutHash(press("5"))).toBeNull();
    expect(shortcutHash(press("0"))).toBeNull();
    expect(shortcutHash(press("x"))).toBeNull();
  });

  it("ignores keys held with a modifier, so browser shortcuts still work", () => {
    expect(shortcutHash(press("1", { ctrlKey: true }))).toBeNull();
    expect(shortcutHash(press("c", { metaKey: true }))).toBeNull();
    expect(shortcutHash(press("2", { altKey: true }))).toBeNull();
  });

  it("ignores keys typed into a field", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    expect(shortcutHash(press("1", { target: input }))).toBeNull();
    expect(shortcutHash(press("c", { target: textarea }))).toBeNull();
  });
});
