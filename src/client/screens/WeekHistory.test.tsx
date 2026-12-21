// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Scorecard, WeekHistoryEntry } from "../../core/week";
import { fakeWeekServer } from "./week-test-server";
import { WeekHistory } from "./WeekHistory";

const emptyCard: Scorecard = {
  morningProtocolDays: 0,
  fuelTargetDays: { hit: 0, logged: 0 },
  deepWorkBlocks: { done: 0, target: null },
  keystonePct: null,
  weightMedianKg: null,
  weightChangeKg: null,
  hrvAvgMs: null,
  hrvBaselineMs: null,
  bigRocks: null,
};
const emptyWeek = (weekStart: string): WeekHistoryEntry => ({
  weekStart,
  scorecard: emptyCard,
  scores: null,
});
const loggedWeek: WeekHistoryEntry = {
  weekStart: "2026-12-14",
  scorecard: {
    ...emptyCard,
    keystonePct: 80,
    deepWorkBlocks: { done: 9, target: 10 },
    weightMedianKg: 70.4,
    weightChangeKg: 0.3,
    bigRocks: { done: 2, total: 3 },
  },
  scores: { energy: 4, training: 3, focus: 5 },
};

function serve(weeks: WeekHistoryEntry[] | null) {
  return fakeWeekServer(
    weeks === null ? {} : { "/api/v1/weeks/history": { weeks } },
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WeekHistory", () => {
  it("shows a loading note first", () => {
    serve([loggedWeek]);
    render(<WeekHistory />);
    expect(screen.getByText(/Loading week history/)).toBeInTheDocument();
  });

  it("lists logged weeks with their numbers and skips empty ones", async () => {
    serve([loggedWeek, emptyWeek("2026-12-07")]);
    render(<WeekHistory />);
    const rows = within(await screen.findByRole("table")).getAllByRole("row");
    expect(rows).toHaveLength(2);
    const row = rows[1];
    if (row === undefined) throw new Error("No week row");
    expect(row).toHaveTextContent("2026-12-14");
    expect(row).toHaveTextContent("4 / 3 / 5");
    expect(row).toHaveTextContent("80%");
    expect(row).toHaveTextContent("9 / 10");
    expect(row).toHaveTextContent("2 / 3");
    expect(row).toHaveTextContent("+0.3 kg");
  });

  it("marks a week without a debrief and shows missing numbers as missing", async () => {
    serve([
      {
        ...loggedWeek,
        scores: null,
        scorecard: { ...emptyCard, keystonePct: 50 },
      },
    ]);
    render(<WeekHistory />);
    const rows = within(await screen.findByRole("table")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("No debrief");
    expect(rows[1]).toHaveTextContent("–");
  });

  it("says what will appear when no past week has data", async () => {
    serve([emptyWeek("2026-12-14"), emptyWeek("2026-12-07")]);
    render(<WeekHistory />);
    expect(await screen.findByText(/No past weeks yet/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    serve(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<WeekHistory />);
    expect(
      await screen.findByRole("button", { name: /try again/i }),
    ).toBeInTheDocument();
  });
});
