import { describe, expect, it } from "vitest";
import {
  emptyPlan,
  isReadyToLock,
  scorecardFor,
  weekToPlan,
  weekToReview,
  weekReviewMarkdown,
  withRock,
  type DayLog,
  type WeekPlan,
  type WeekReview,
} from "./week";

const day = (date: string, fields: Partial<DayLog> = {}): DayLog => ({
  date,
  morningProtocolDone: null,
  fuelTargetHit: null,
  deepWorkBlocks: null,
  bodyweightKg: null,
  hrvMs: null,
  ...fields,
});

const plan: WeekPlan = {
  ...emptyPlan("2026-12-21"),
  bigRocks: [
    { area: "work", text: "Ship the check-in", done: true },
    { area: "training", text: "All lifts", done: false },
    { area: "personal", text: "Call family", done: true },
  ],
  ifThenRules: [
    {
      obstacle: "Late train",
      ifCue: "I get home after 19:30",
      thenAction: "do a 30 min top-set session",
    },
  ],
  targets: {
    liftingSessions: 4,
    cardioSessions: 2,
    dailyKcal: null,
    deepWorkBlocks: 10,
  },
  lockedAtUtc: "2026-12-20T18:00:00.000Z",
};

describe("which week to plan and review", () => {
  it("plans the coming week from Saturday on, and this week on weekdays", () => {
    expect(weekToPlan("2026-12-26")).toBe("2026-12-28"); // Saturday
    expect(weekToPlan("2026-12-27")).toBe("2026-12-28"); // Sunday
    expect(weekToPlan("2026-12-21")).toBe("2026-12-21"); // Monday
    expect(weekToPlan("2026-12-25")).toBe("2026-12-21"); // Friday
  });

  it("reviews last week on Monday, and this week on other days", () => {
    expect(weekToReview("2026-12-21")).toBe("2026-12-14");
    expect(weekToReview("2026-12-25")).toBe("2026-12-21");
    expect(weekToReview("2026-12-27")).toBe("2026-12-21");
  });
});

describe("isReadyToLock", () => {
  it("needs all 3 big rocks written", () => {
    expect(isReadyToLock(plan)).toBe(true);
    expect(isReadyToLock(withRock(plan, 1, { text: "  " }))).toBe(false);
  });

  it("needs every if-then rule filled in", () => {
    expect(
      isReadyToLock({
        ...plan,
        ifThenRules: [{ obstacle: "x", ifCue: "", thenAction: "y" }],
      }),
    ).toBe(false);
    expect(isReadyToLock({ ...plan, ifThenRules: [] })).toBe(true);
  });
});

describe("withRock", () => {
  it("changes one rock and keeps the other two", () => {
    const changed = withRock(plan, 2, { done: false });
    expect(changed.bigRocks.map((rock) => rock.done)).toEqual([
      true,
      false,
      false,
    ]);
    expect(plan.bigRocks[2].done).toBe(true);
  });
});

describe("scorecardFor", () => {
  const thisWeek = ["21", "22", "23", "24", "25", "26", "27"].map(
    (d) => `2026-12-${d}`,
  );

  it("counts keystones over the 7 days", () => {
    const days = thisWeek.map((date, i) =>
      day(date, {
        morningProtocolDone: i < 5,
        fuelTargetHit: i < 3 ? true : i < 6 ? false : null,
        deepWorkBlocks: 2,
      }),
    );
    const card = scorecardFor("2026-12-21", days, plan);
    expect(card.morningProtocolDays).toBe(5);
    expect(card.fuelTargetDays).toEqual({ hit: 3, logged: 6 });
    expect(card.deepWorkBlocks).toEqual({ done: 14, target: 10 });
    expect(card.keystonePct).toBe(57); // (5 + 3) of 14
  });

  it("uses the 7-day median weight and its change from the week before", () => {
    const days = [
      ...["14", "15", "16"].map((d) =>
        day(`2026-12-${d}`, { bodyweightKg: 70 }),
      ),
      day("2026-12-21", { bodyweightKg: 70.2 }),
      day("2026-12-22", { bodyweightKg: 75 }), // one odd reading doesn't move a median
      day("2026-12-23", { bodyweightKg: 70.4 }),
    ];
    const card = scorecardFor("2026-12-21", days, plan);
    expect(card.weightMedianKg).toBe(70.4);
    expect(card.weightChangeKg).toBe(0.4);
  });

  it("compares the week's HRV with the 30 days before it", () => {
    const before = Array.from({ length: 12 }, (_, i) =>
      day(`2026-12-${String(i + 1).padStart(2, "0")}`, { hrvMs: 60 }),
    );
    const days = [
      ...before,
      ...thisWeek.slice(0, 3).map((date) => day(date, { hrvMs: 54 })),
    ];
    const card = scorecardFor("2026-12-21", days, plan);
    expect(card.hrvAvgMs).toBe(54);
    expect(card.hrvBaselineMs).toBe(60);
  });

  it("counts big rocks done", () => {
    expect(scorecardFor("2026-12-21", [], plan).bigRocks).toEqual({
      done: 2,
      total: 3,
    });
  });

  it("shows everything as missing when there is no data", () => {
    const card = scorecardFor("2026-12-21", [], null);
    expect(card).toEqual({
      morningProtocolDays: 0,
      fuelTargetDays: { hit: 0, logged: 0 },
      deepWorkBlocks: { done: 0, target: null },
      keystonePct: null,
      weightMedianKg: null,
      weightChangeKg: null,
      hrvAvgMs: null,
      hrvBaselineMs: null,
      bigRocks: null,
    });
  });
});

describe("weekReviewMarkdown", () => {
  const review: WeekReview = {
    weekStart: "2026-12-21",
    energyScore: 4,
    trainingScore: 3,
    focusScore: 5,
    diagnosis: "Late trains ate two sessions.",
    ruleAudits: ["keep"],
    biggestWin: "Never missed the morning protocol",
    biggestFriction: "Commute",
    nextWeekUpgrade: "Pack the gym bag the night before",
    savedAtUtc: "2026-12-26T10:00:00.000Z",
  };

  it("starts with YAML front matter that holds only numbers and dates", () => {
    const card = scorecardFor(
      "2026-12-21",
      [day("2026-12-21", { bodyweightKg: 70.2 })],
      plan,
    );
    const markdown = weekReviewMarkdown(review, plan, card);
    expect(
      markdown.startsWith(
        "---\ntype: weekly-review\nweek: 2026-W52\nweek_start: 2026-12-21\n",
      ),
    ).toBe(true);
    expect(markdown).toContain("energy: 4\n");
    expect(markdown).toContain("weight_median_kg: 70.2\n");
    expect(markdown).toContain("hrv_avg_ms: null\n");
    expect(markdown).toContain("big_rocks_done: 2\n");
  });

  it("lists rocks as tasks, rules with their verdicts, and the reflection", () => {
    const markdown = weekReviewMarkdown(
      review,
      plan,
      scorecardFor("2026-12-21", [], plan),
    );
    expect(markdown).toContain("- [x] Ship the check-in");
    expect(markdown).toContain("- [ ] All lifts");
    expect(markdown).toContain(
      "- IF I get home after 19:30 THEN do a 30 min top-set session (keep)",
    );
    expect(markdown).toContain("Pack the gym bag the night before");
  });

  it("works without a plan for the week", () => {
    const markdown = weekReviewMarkdown(
      review,
      null,
      scorecardFor("2026-12-21", [], null),
    );
    expect(markdown).toContain("No plan was locked for this week.");
  });
});
