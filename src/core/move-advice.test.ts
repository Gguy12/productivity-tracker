import { describe, expect, it } from "vitest";
import { adviceForMost, adviceText, moveAdvice, workoutGroup } from "./move-advice";

// The week of Sunday 2026-12-20 to Saturday 2026-12-26. Today is Tuesday the 22nd; Push was missed on Monday.
const TODAY = "2026-12-22";
const MISSED_PUSH = { date: "2026-12-21", workoutName: "Push" };
const w = (date: string, workoutName: string) => ({ date, workoutName });

describe("workoutGroup", () => {
  it("sorts workouts by their names", () => {
    expect(workoutGroup("Push A")).toBe("push-pull");
    expect(workoutGroup("Pull day")).toBe("push-pull");
    expect(workoutGroup("Upper body")).toBe("upper");
    expect(workoutGroup("Lower")).toBe("lower");
    expect(workoutGroup("Legs")).toBe("lower");
    expect(workoutGroup("Easy run")).toBe("cardio");
    expect(workoutGroup("Zone 2 cardio")).toBe("cardio");
    expect(workoutGroup("Full body")).toBe("other");
  });
});

describe("moveAdvice", () => {
  it("moves it to the first free day when 2 rest days are still left", () => {
    // Busy: Sun (done), Wed and Fri planned. Free from today: Tue, Thu, Sat. Moving to Tue leaves 3 rest days.
    const advice = moveAdvice(MISSED_PUSH, { today: TODAY, scheduled: [MISSED_PUSH, w("2026-12-23", "Pull"), w("2026-12-25", "Legs")], doneDates: ["2026-12-20"] });
    expect(advice).toEqual({ kind: "move", workoutName: "Push", to: "2026-12-22" });
  });

  it("swaps out the least important later workout rather than lose a rest day", () => {
    // Sun, Tue, Wed, Thu, Fri busy: only Mon (missed) and Sat are rest days.
    const scheduled = [MISSED_PUSH, w("2026-12-22", "Pull"), w("2026-12-23", "Upper"), w("2026-12-24", "Easy run"), w("2026-12-25", "Legs")];
    const advice = moveAdvice(MISSED_PUSH, { today: TODAY, scheduled, doneDates: ["2026-12-20"] });
    expect(advice).toEqual({ kind: "swap", workoutName: "Push", to: "2026-12-24", replaces: "Easy run" });
  });

  it("swaps legs before upper when there is no cardio to give up", () => {
    const scheduled = [MISSED_PUSH, w("2026-12-22", "Pull"), w("2026-12-23", "Upper"), w("2026-12-24", "Legs"), w("2026-12-25", "Pull")];
    expect(moveAdvice(MISSED_PUSH, { today: TODAY, scheduled, doneDates: ["2026-12-20"] })).toMatchObject({ kind: "swap", replaces: "Legs" });
  });

  it("never swaps out something more important than the missed workout", () => {
    const missedRun = w("2026-12-21", "Easy run");
    const scheduled = [missedRun, w("2026-12-22", "Pull"), w("2026-12-23", "Upper"), w("2026-12-24", "Push"), w("2026-12-25", "Legs")];
    expect(moveAdvice(missedRun, { today: TODAY, scheduled, doneDates: ["2026-12-20"] })).toEqual({ kind: "skip", workoutName: "Easy run" });
  });

  it("counts a day with something done as busy even if nothing was planned", () => {
    // Done on Sun and Tue (today, unplanned), planned Wed to Fri: only Mon and Sat rest.
    const scheduled = [MISSED_PUSH, w("2026-12-23", "Pull"), w("2026-12-24", "Upper"), w("2026-12-25", "Upper")];
    const advice = moveAdvice(MISSED_PUSH, { today: TODAY, scheduled, doneDates: ["2026-12-20", "2026-12-22"] });
    expect(advice).toEqual({ kind: "swap", workoutName: "Push", to: "2026-12-24", replaces: "Upper" });
  });

  it("only looks at the rest of this week", () => {
    // Saturday: the only day left is today, and it is free with plenty of rest.
    expect(moveAdvice(w("2026-12-25", "Push"), { today: "2026-12-26", scheduled: [w("2026-12-25", "Push"), w("2026-12-27", "Pull")], doneDates: [] })).toEqual({
      kind: "move",
      workoutName: "Push",
      to: "2026-12-26",
    });
  });
});

describe("adviceText", () => {
  it("says where to move it, naming today as today", () => {
    expect(adviceText({ kind: "move", workoutName: "Push", to: "2026-12-24" }, TODAY)).toBe("Move it to Thursday: you still keep 2 rest days.");
    expect(adviceText({ kind: "move", workoutName: "Push", to: TODAY }, TODAY)).toBe("Move it to today: you still keep 2 rest days.");
  });

  it("names what to give up in a swap", () => {
    expect(adviceText({ kind: "swap", workoutName: "Push", to: "2026-12-24", replaces: "Easy run" }, TODAY)).toBe(
      "Do it Thursday instead of Easy run, so you keep 2 rest days.",
    );
  });

  it("says to let it go when there is no room", () => {
    expect(adviceText({ kind: "skip", workoutName: "Run" }, TODAY)).toMatch(/Pick it up next week/);
  });
});

describe("adviceForMost", () => {
  it("advises on the most important missed workout", () => {
    const missed = [w("2026-12-21", "Easy run"), MISSED_PUSH];
    expect(adviceForMost(missed, { today: TODAY, scheduled: missed, doneDates: [] })).toMatchObject({ workoutName: "Push" });
  });

  it("has nothing to say when nothing was missed", () => {
    expect(adviceForMost([], { today: TODAY, scheduled: [], doneDates: [] })).toBeNull();
  });
});
