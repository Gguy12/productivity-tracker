import { describe, expect, it } from "vitest";
import { focusItems, workingSetsLast7Days, type FocusInputs } from "./focus";
import { DEFAULT_TARGET_BANDS } from "./lifts";
import { emptyPlan, withRock } from "./week";

const THURSDAY = "2026-12-24"; // day 5 of the week that starts Sunday 2026-12-20

const plan = withRock(
  withRock(withRock(emptyPlan("2026-12-20", { liftingSessions: 4, cardioSessions: 2, deepWorkBlocks: 10 }), 0, { text: "Ship the planner", done: true }), 1, { text: "All lifts" }),
  2,
  { text: "Call family" },
);

const onTrack: FocusInputs = {
  today: THURSDAY,
  plan: withRock(withRock(plan, 1, { done: true }), 2, { done: true }),
  liftTrackGoal: null,
  liftSessionsDone: 3,
  cardioSessionsDone: 2,
  deepWorkBlocksDone: 8,
  muscleSets: { chest: 12, back: 12, quads: 12, hamstrings: 10, delts: 10, biceps: 8, triceps: 8, core: 6 },
  muscleTargets: DEFAULT_TARGET_BANDS,
  weight: null,
};

const ids = (inputs: FocusInputs) => focusItems(inputs).map((item) => item.id);

describe("focusItems", () => {
  it("is empty when every goal is on pace", () => {
    expect(focusItems(onTrack)).toEqual([]);
  });

  it("flags a weekly target behind pace, with the numbers", () => {
    // 5 of 7 days gone: 4 lifts a week means at least 2 by now.
    const items = focusItems({ ...onTrack, liftSessionsDone: 1 });
    expect(items).toEqual([
      expect.objectContaining({ id: "lifting", title: "Lifting sessions", detail: "1 of 4 done, 3 days left." }),
    ]);
  });

  it("uses the LiftTrack goal for lifting when there is no Kickoff plan", () => {
    const items = focusItems({ ...onTrack, plan: null, liftTrackGoal: 5, liftSessionsDone: 1 });
    expect(items.map((i) => i.id)).toEqual(["lifting", "kickoff"]);
    expect(items[0]?.detail).toBe("1 of 5 done, 3 days left.");
  });

  it("asks for a Kickoff when the week has no plan", () => {
    expect(focusItems({ ...onTrack, plan: null })).toEqual([
      expect.objectContaining({ id: "kickoff", title: "No Kickoff for this week", href: "#kickoff" }),
    ]);
  });

  it("lists big rocks still open from Wednesday on", () => {
    expect(ids({ ...onTrack, plan })).toEqual(["rock-1", "rock-2"]);
    expect(ids({ ...onTrack, plan, today: "2026-12-21" })).toEqual([]);
  });

  it("names muscle groups under their weekly band, worst first, at most 2", () => {
    const muscleSets = { ...onTrack.muscleSets, quads: 2, hamstrings: 4, core: 3 };
    const items = focusItems({ ...onTrack, muscleSets });
    expect(items.map((i) => i.id)).toEqual(["muscle-quads", "muscle-hamstrings"]);
    expect(items[0]).toMatchObject({ title: "Quads", detail: "2 working sets in 7 days; your band is 10 to 20." });
  });

  it("leaves muscles out when nothing was lifted in 7 days, so it doesn't list every group", () => {
    const muscleSets = Object.fromEntries(Object.keys(onTrack.muscleSets).map((g) => [g, 0])) as FocusInputs["muscleSets"];
    expect(ids({ ...onTrack, muscleSets })).toEqual([]);
  });

  it("brings in body weight when it is off the lean-bulk pace", () => {
    const weight = { verdict: "slipping" as const, severity: 0.08, why: "Barely gaining on a bulk: +0.02% a week (70 to 70.0 kg)." };
    expect(focusItems({ ...onTrack, weight })).toEqual([
      expect.objectContaining({ id: "weight", title: "Body weight", detail: weight.why }),
    ]);
    expect(ids({ ...onTrack, weight: { ...weight, verdict: "steady" } })).toEqual([]);
  });

  it("puts the goal furthest behind first", () => {
    // Lifting is 0 of an expected 2.9 by now, deep work 6 of an expected 7.1.
    const items = focusItems({ ...onTrack, liftSessionsDone: 0, deepWorkBlocksDone: 6 });
    expect(items.map((i) => i.id)).toEqual(["lifting", "deep-work"]);
  });
});

describe("workingSetsLast7Days", () => {
  it("counts every working set of the 7 days ending today, with or without RPE, by muscle group", () => {
    const set = (date: string, exerciseName = "Squat", setType = "WORKING") => ({ date, exerciseName, setType });
    const counts = workingSetsLast7Days(
      [set("2026-12-18"), set("2026-12-17"), set("2026-12-24"), set("2026-12-24", "Squat", "WARMUP"), set("2026-12-24", "Mystery lift"), set("2026-12-25")],
      { Squat: "quads" },
      THURSDAY,
    );
    expect(counts.quads).toBe(2);
    expect(counts.chest).toBe(0);
  });
});
