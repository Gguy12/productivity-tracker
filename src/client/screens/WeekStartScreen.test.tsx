// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyPlan } from "../../core/week";
import { fakeWeekServer } from "./week-test-server";
import { WeekStartScreen } from "./WeekStartScreen";

const current = { planWeekStart: "2026-12-28", reviewWeekStart: "2026-12-21" };

function serve(lastUpgrade: string | null = null) {
  return fakeWeekServer({
    "/api/v1/weeks/current": current,
    "/api/v1/weeks/2026-12-28/plan": { plan: emptyPlan("2026-12-28"), lastUpgrade },
  });
}

async function goToStep(name: string) {
  while (!screen.queryByRole("heading", { name: new RegExp(name) })) {
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
  }
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("WeekStartScreen", () => {
  it("plans the coming week and shows last week's system upgrade on top", async () => {
    serve("Pack the gym bag the night before");
    render(<WeekStartScreen />);
    expect(await screen.findByText(/Week 53/)).toBeInTheDocument();
    expect(screen.getByText("Pack the gym bag the night before")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Reality check/ })).toBeInTheDocument();
  });

  it("plans titled deep work sessions and a shallow task, and the deep work target follows the sessions", async () => {
    const { puts } = serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("Deep and shallow work");
    await userEvent.type(screen.getByLabelText("Deep work goal this week"), "Thesis draft");
    await userEvent.click(screen.getByRole("button", { name: "Add deep work session" }));
    await userEvent.click(screen.getByRole("button", { name: "Add deep work session" }));
    await userEvent.type(screen.getByLabelText("Deep work session 2"), "Chapter 3");
    await userEvent.click(screen.getByRole("button", { name: "Add shallow task" }));
    await userEvent.type(screen.getByLabelText("Task"), "Cook for the week");
    await userEvent.click(screen.getByRole("button", { name: "45 min" }));
    await goToStep("Targets");

    expect(screen.getByText(/Deep work blocks/)).toHaveTextContent("Deep work blocks: 2");
    await vi.waitFor(() => {
      expect(puts.at(-1)?.body).toMatchObject({
        work: { deepGoal: "Thesis draft", deepSessions: [{ title: "" }, { title: "Chapter 3" }], shallowTasks: [{ title: "Cook for the week", durationMin: 45 }] },
        targets: { deepWorkBlocks: 2 },
      });
    });
  });

  it("toggles friction chips", async () => {
    serve();
    render(<WeekStartScreen />);
    const chip = await screen.findByRole("button", { name: "Deload week" });
    await userEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
  });

  it("says what's missing when Lock week is pressed too early, goes there, then locks the week", async () => {
    const { puts } = serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("Targets");
    await userEvent.click(screen.getByRole("button", { name: "Lock week" }));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Big rock 1 is empty");
    expect(alert).toHaveTextContent("Big rock 3 is empty");
    expect(puts.some((p) => (p.body as { lockedAtUtc?: unknown }).lockedAtUtc != null)).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Go to 3 big rocks" }));
    expect(screen.getByRole("heading", { name: /3 big rocks/ })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Work or study rock"), "Ship the week planner");
    await userEvent.type(screen.getByLabelText("Training rock"), "All lifts");
    await userEvent.type(screen.getByLabelText("Personal rock"), "Read 2 chapters");
    await goToStep("Targets");
    await userEvent.click(screen.getByRole("button", { name: "Lock week" }));

    expect(await screen.findByText(/Locked/)).toBeInTheDocument();
    const locked = puts.at(-1);
    expect(locked?.url).toBe("/api/v1/weeks/2026-12-28/plan");
    expect(locked?.body).toMatchObject({
      bigRocks: [{ text: "Ship the week planner" }, { text: "All lifts" }, { text: "Read 2 chapters" }],
      lockedAtUtc: expect.any(String) as unknown,
    });
  });

  it("allows at most 2 if-then rules", async () => {
    serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("If-then rules");
    await userEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a rule" }));
    expect(screen.queryByRole("button", { name: "Add a rule" })).not.toBeInTheDocument();
    expect(screen.getAllByLabelText("IF")).toHaveLength(2);
  });

  it("changes targets with steppers", async () => {
    serve();
    render(<WeekStartScreen />);
    await screen.findByRole("heading", { name: /Reality check/ });
    await goToStep("Targets");
    const [moreLifting] = screen.getAllByRole("button", { name: "One more" });
    if (!moreLifting) throw new Error("No stepper");
    await userEvent.click(moreLifting);
    expect(screen.getByRole("group", { name: "Lifting sessions" })).toHaveTextContent("4");
  });

  it("opens offline with an empty plan for this device's week", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<WeekStartScreen />);
    expect(await screen.findByRole("heading", { name: /Reality check/ })).toBeInTheDocument();
  });
});

describe("WeekStartScreen coaching", () => {
  const coach = {
    lastWeek: { weekStart: "2026-12-21", done: 2, liftSessions: 2, goal: 5, missed: [{ date: "2026-12-22", workoutName: "Legs" }] },
    // The starter target is 3 lifting sessions, so a suggestion of 4 differs from it.
    suggestion: { workouts: 4, why: "Last 4 weeks: 3, 4, 2, 3. Aim one above your usual, building back to 5." },
    recurring: [{ reason: "tired", count: 3 }],
  };
  const serveCoach = () =>
    fakeWeekServer({
      "/api/v1/weeks/current": current,
      "/api/v1/weeks/2026-12-28/plan": { plan: emptyPlan("2026-12-28"), lastUpgrade: null, coach },
    });

  it("opens with last week's numbers and the miss reason that keeps coming back", async () => {
    serveCoach();
    render(<WeekStartScreen />);
    const numbers = await screen.findByRole("region", { name: "Your numbers" });
    expect(numbers).toHaveTextContent("Last week: 2/5 workouts, 1 planned missed.");
    expect(numbers).toHaveTextContent("Misses keep coming from: too tired (3).");
  });

  it("plans a backup for the hardest day", async () => {
    const { puts } = serveCoach();
    render(<WeekStartScreen />);
    await userEvent.click(await screen.findByRole("button", { name: "Wed" }));
    await userEvent.type(screen.getByLabelText("If that day goes wrong, my short backup workout is"), "Squats only");
    await vi.waitFor(() => {
      expect(puts.at(-1)?.body).toMatchObject({ hardestDay: "wednesday", backupPlan: "Squats only" });
    });
  });

  it("offers a realistic number of lifting sessions and uses it on request", async () => {
    serveCoach();
    render(<WeekStartScreen />);
    await screen.findByRole("region", { name: "Your numbers" });
    await goToStep("Targets");
    expect(screen.getByText(/Aim one above your usual, building back to 5/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use 4" }));
    expect(within(screen.getByRole("group", { name: "Lifting sessions" })).getByText("4")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Use 4" })).not.toBeInTheDocument();
  });
});
