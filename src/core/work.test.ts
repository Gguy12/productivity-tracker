import { describe, expect, it } from "vitest";
import {
  DEEP_WORK_SEC,
  EMPTY_WORK_PLAN,
  finishedAt,
  itemOf,
  remainingSec,
  workItems,
  workSummary,
  type WorkPlan,
  type WorkSession,
} from "./work";

const PLAN: WorkPlan = {
  deepGoal: "Ship the thesis draft",
  deepSessions: [
    { id: "d1", title: "Chapter 2" },
    { id: "d2", title: "Chapter 3" },
  ],
  shallowTasks: [{ id: "s1", title: "Clean the room", durationMin: 30 }],
};

function session(changes: Partial<WorkSession>): WorkSession {
  return {
    id: 1,
    kind: "deep",
    weekStart: "2026-12-20",
    itemId: "d1",
    title: "Chapter 2",
    plannedSec: DEEP_WORK_SEC,
    startedAtUtc: "2026-12-21T08:00:00.000Z",
    endedAtUtc: null,
    review: null,
    ...changes,
  };
}

const at = (iso: string) => new Date(iso);
const review = { kind: "deep", focusScore: 4, output: "some", distractions: 2, phoneAway: true, challenge: "right", energyScore: 3, nextStep: "" } as const;

describe("itemOf", () => {
  it("gives a deep work session 3 hours", () => {
    expect(itemOf(PLAN, "deep", "d2")).toEqual({ title: "Chapter 3", plannedSec: 3 * 60 * 60 });
  });

  it("gives a shallow task its own length", () => {
    expect(itemOf(PLAN, "shallow", "s1")).toEqual({ title: "Clean the room", plannedSec: 30 * 60 });
  });

  it("finds nothing for an item that isn't in the plan", () => {
    expect(itemOf(PLAN, "deep", "s1")).toBeNull();
    expect(itemOf(EMPTY_WORK_PLAN, "shallow", "s1")).toBeNull();
  });
});

describe("remainingSec", () => {
  it("counts down from the start", () => {
    expect(remainingSec(session({}), at("2026-12-21T09:00:00Z"))).toBe(2 * 60 * 60);
  });

  it("stops at zero once time is up", () => {
    expect(remainingSec(session({}), at("2026-12-21T12:30:00Z"))).toBe(0);
  });

  it("freezes when the session ended early", () => {
    expect(remainingSec(session({ endedAtUtc: "2026-12-21T10:00:00.000Z" }), at("2026-12-21T11:00:00Z"))).toBe(60 * 60);
  });
});

describe("finishedAt", () => {
  it("is now when finished early", () => {
    expect(finishedAt(session({}), at("2026-12-21T09:15:00Z"))).toBe("2026-12-21T09:15:00.000Z");
  });

  it("is the planned end when finished late, so time away from the app doesn't count", () => {
    expect(finishedAt(session({}), at("2026-12-21T15:00:00Z"))).toBe("2026-12-21T11:00:00.000Z");
  });
});

describe("workItems", () => {
  it("lists every planned session and task as not started", () => {
    expect(workItems(PLAN, [], at("2026-12-21T08:00:00Z")).map((i) => [i.kind, i.title, i.status])).toEqual([
      ["deep", "Chapter 2", "todo"],
      ["deep", "Chapter 3", "todo"],
      ["shallow", "Clean the room", "todo"],
    ]);
  });

  it("follows a session from running to review to done", () => {
    const now = at("2026-12-21T09:00:00Z");
    const running = session({});
    expect(workItems(PLAN, [running], now)[0]?.status).toBe("running");
    // Time ran out with the app closed: it still needs finishing and a review.
    expect(workItems(PLAN, [running], at("2026-12-21T12:00:00Z"))[0]?.status).toBe("time-up");
    const ended = session({ endedAtUtc: "2026-12-21T11:00:00.000Z" });
    expect(workItems(PLAN, [ended], now)[0]?.status).toBe("needs-review");
    const reviewed = session({ endedAtUtc: "2026-12-21T11:00:00.000Z", review });
    expect(workItems(PLAN, [reviewed], now)[0]?.status).toBe("done");
  });

  it("keeps a session with its item after an earlier item is removed", () => {
    const chapter3 = session({ itemId: "d2", title: "Chapter 3", endedAtUtc: "2026-12-21T09:00:00.000Z", review });
    const withoutChapter2 = { ...PLAN, deepSessions: [{ id: "d2", title: "Chapter 3" }] };
    expect(workItems(withoutChapter2, [chapter3], at("2026-12-21T10:00:00Z"))[0]?.status).toBe("done");
  });

  it("uses the latest session of an item that was started again", () => {
    const first = session({ id: 1, endedAtUtc: "2026-12-21T08:10:00.000Z", review });
    const second = session({ id: 2, startedAtUtc: "2026-12-21T09:00:00.000Z" });
    expect(workItems(PLAN, [second, first], at("2026-12-21T09:30:00Z"))[0]?.session?.id).toBe(2);
  });
});

describe("workSummary", () => {
  it("is empty with no plan and no sessions", () => {
    expect(workSummary(EMPTY_WORK_PLAN, [])).toEqual({
      deepDone: 0,
      deepPlanned: 0,
      focusedMin: 0,
      avgFocus: null,
      avgDistractions: null,
      shallowDone: 0,
      shallowPlanned: 0,
    });
  });

  it("counts finished sessions and averages only the reviewed ones", () => {
    const sessions = [
      session({ id: 1, endedAtUtc: "2026-12-21T10:30:00.000Z", review }),
      session({ id: 2, itemId: "d2", endedAtUtc: "2026-12-21T09:00:00.000Z", review: { ...review, focusScore: 2, distractions: 5 } }),
      session({ id: 3, itemId: "d2", startedAtUtc: "2026-12-22T08:00:00.000Z", endedAtUtc: "2026-12-22T09:00:00.000Z" }),
      session({ id: 4, kind: "shallow", itemId: "s1", plannedSec: 1800, endedAtUtc: "2026-12-21T08:30:00.000Z" }),
      session({ id: 5, startedAtUtc: "2026-12-23T08:00:00.000Z" }),
    ];
    expect(workSummary(PLAN, sessions)).toEqual({
      deepDone: 3,
      deepPlanned: 2,
      focusedMin: 150 + 60 + 60,
      avgFocus: 3,
      avgDistractions: 3.5,
      shallowDone: 1,
      shallowPlanned: 1,
    });
  });
});
