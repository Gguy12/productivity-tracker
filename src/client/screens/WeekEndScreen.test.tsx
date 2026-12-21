// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyPlan, emptyReview, scorecardFor, type WeekPlan } from "../../core/week";
import { fakeWeekServer } from "./week-test-server";
import { WeekEndScreen } from "./WeekEndScreen";

const plan: WeekPlan = {
  ...emptyPlan("2026-12-21"),
  bigRocks: [
    { area: "work", text: "Ship it", done: true },
    { area: "training", text: "All lifts", done: false },
    { area: "personal", text: "Read", done: true },
  ],
  ifThenRules: [{ obstacle: "Late train", ifCue: "I get home after 19:30", thenAction: "do a short session" }],
  lockedAtUtc: "2026-12-21T07:00:00.000Z",
};
const scorecard = scorecardFor(
  "2026-12-21",
  [{ date: "2026-12-22", deepWorkBlocks: 3, bodyweightKg: 70.2, hrvMs: null }],
  plan,
);

const legsMissed = { date: "2026-12-22", workoutName: "Legs", reason: null, note: "" };
const training = { weekStart: "2026-12-21", done: 4, liftSessions: 2, goal: 5, missed: [{ date: "2026-12-22", workoutName: "Legs" }] };

function serve() {
  return fakeWeekServer({
    "/api/v1/weeks/current": { planWeekStart: "2026-12-28", reviewWeekStart: "2026-12-21" },
    "/api/v1/weeks/2026-12-21/review": { review: { ...emptyReview("2026-12-21", 1), misses: [legsMissed] }, plan, scorecard, training, sleep: { avgHours: 6.4, nights: 6 } },
  });
}

async function next(times: number) {
  for (let i = 0; i < times; i++) await userEvent.click(screen.getByRole("button", { name: "Next" }));
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("WeekEndScreen", () => {
  it("opens on the scorecard, with missing data named as missing", async () => {
    serve();
    render(<WeekEndScreen />);
    expect(await screen.findByText("70.2 kg")).toBeInTheDocument();
    expect(screen.queryByText("Morning protocol")).not.toBeInTheDocument();
    expect(screen.queryByText("Fuel target")).not.toBeInTheDocument();
    expect(screen.getByText("2/3")).toBeInTheDocument();
    expect(screen.getByText("4/5")).toBeInTheDocument();
    expect(screen.getByText("6.4 h (6 nights)")).toBeInTheDocument();
    expect(screen.getByText("Missing · not enough readings")).toBeInTheDocument();
  });

  it("asks why each missed workout didn't happen, and offers a change for the most common reason", async () => {
    const { puts } = serve();
    render(<WeekEndScreen />);
    await screen.findByText("70.2 kg");
    await next(1);
    const legs = screen.getByRole("group", { name: "Legs, Tue, Dec 22" });
    await userEvent.click(within(legs).getByRole("button", { name: "Too tired" }));
    await next(2);
    await userEvent.click(screen.getByRole("button", { name: "Train before work on the hardest days, or do the short version" }));
    expect(screen.getByLabelText("One change for next week")).toHaveValue("Train before work on the hardest days, or do the short version");
    await next(1);
    await userEvent.click(screen.getByRole("button", { name: "Save debrief" }));
    expect(puts.at(-1)?.body).toMatchObject({ misses: [{ ...legsMissed, reason: "tired" }] });
  });

  it("says so when nothing was missed", async () => {
    fakeWeekServer({
      "/api/v1/weeks/current": { planWeekStart: "2026-12-28", reviewWeekStart: "2026-12-21" },
      "/api/v1/weeks/2026-12-21/review": { review: emptyReview("2026-12-21", 1), plan, scorecard, training: { ...training, missed: [] } },
    });
    render(<WeekEndScreen />);
    await screen.findByText("70.2 kg");
    await next(1);
    expect(screen.getByText("No planned workout was missed this week.")).toBeInTheDocument();
  });

  it("audits each rule and saves the debrief", async () => {
    const { puts } = serve();
    render(<WeekEndScreen />);
    await screen.findByText("70.2 kg");
    await next(2);
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Energy and recovery" })).getByRole("radio", { name: "4" }));
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Stress outside training (5 is high)" })).getByRole("radio", { name: "2" }));
    await userEvent.type(screen.getByLabelText("Any pain or niggles?"), "Left knee");
    await next(1);
    await userEvent.click(within(screen.getByRole("group", { name: "Rule 1" })).getByRole("button", { name: "Worked, keep" }));
    await userEvent.type(screen.getByLabelText("One change for next week"), "Pack the bag");
    await next(1);
    await userEvent.click(screen.getByRole("button", { name: "Save debrief" }));

    const saved = puts.at(-1);
    expect(saved?.url).toBe("/api/v1/weeks/2026-12-21/review");
    expect(saved?.body).toMatchObject({ energyScore: 4, stressScore: 2, painNote: "Left knee", ruleAudits: ["keep"], nextWeekUpgrade: "Pack the bag" });
    expect((saved?.body as { savedAtUtc: string | null }).savedAtUtc).not.toBeNull();
  });

  it("copies the review as Markdown with front matter", async () => {
    serve();
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<WeekEndScreen />);
    await screen.findByText("70.2 kg");
    await next(4);
    await userEvent.click(screen.getByRole("button", { name: "Copy as Obsidian Markdown" }));
    expect(writeText.mock.calls[0]?.[0]).toMatch(/^---\ntype: weekly-review\nweek: 2026-W52\n/);
    expect(await screen.findByText("Copied.")).toBeInTheDocument();
  });

  it("keeps answers on the device when offline", async () => {
    fakeWeekServer({
      "/api/v1/weeks/current": { planWeekStart: "2026-12-28", reviewWeekStart: "2026-12-21" },
      "/api/v1/weeks/2026-12-21/review": { review: emptyReview("2026-12-21", 1), plan, scorecard },
    }).fetchMock.mockImplementation((_input, init) =>
      init?.method === "PUT" ? Promise.reject(new TypeError("offline")) : Promise.reject(new TypeError("offline")),
    );
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<WeekEndScreen />);
    expect(await screen.findByText(/The scorecard needs a connection/)).toBeInTheDocument();
    await next(4);
    await userEvent.click(screen.getByRole("button", { name: "Save debrief" }));
    expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
    expect(localStorage.getItem("week-outbox")).toContain("savedAtUtc");
  });
});
