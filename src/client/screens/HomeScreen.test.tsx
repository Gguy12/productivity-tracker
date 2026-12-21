// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays } from "../../core/dates";
import type { HomeView } from "../../core/home-view";
import type { LiftSet } from "../../core/lifts";
import { trendWeeks } from "../../core/signals";
import { HomeScreen } from "./HomeScreen";

const TODAY = "2026-12-24"; // a Thursday
const WEEKS = trendWeeks(TODAY);

const set = (date: string, workoutName = "Push"): LiftSet => ({
  date, workoutName, exerciseName: "Bench Press", setNumber: 1, setType: "WORKING", weightKg: 80, reps: 8, rpe: null,
});

const EMPTY: HomeView = { today: TODAY, sets: [], sessions: [], days: [], scheduled: [], goals: [], muscleGroups: {} };

// 4 workouts a week for 10 weeks, then 1 a week: workouts are slipping. A goal of 4 every week.
const SLIPPING: HomeView = {
  ...EMPTY,
  sets: WEEKS.flatMap((weekStart, w) => Array.from({ length: w < 10 ? 4 : 1 }, (_, d) => set(addDays(weekStart, d)))),
  goals: [...WEEKS, "2026-12-20"].map((weekStart) => ({ weekStart, goal: 4 })),
  scheduled: [
    { date: "2026-12-22", workoutName: "Legs" },
    { date: TODAY, workoutName: "Pull" },
  ],
};

function serve(home: HomeView | "fail") {
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "/api/v1/home" && home !== "fail") return Promise.resolve(new Response(JSON.stringify(home)));
    return Promise.resolve(new Response("{}", { status: 500 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HomeScreen", () => {
  it("says it is loading the trends", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<HomeScreen />);
    expect(screen.getByText("Loading trends…")).toBeInTheDocument();
  });

  it("offers a retry when the trends fail to load", async () => {
    const fetchMock = serve("fail");
    render(<HomeScreen />);
    const alert = await screen.findByText("Couldn't load your trends.");
    expect(alert).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(fetchMock.mock.calls.filter(([url]) => url === "/api/v1/home")).toHaveLength(2);
  });

  it("points to Account to connect when there is no data yet", async () => {
    serve(EMPTY);
    render(<HomeScreen />);
    expect(await screen.findByRole("link", { name: "Open Account to connect" })).toHaveAttribute("href", "#account");
  });

  it("shows this week's count against the goal and the next workout", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const week = await screen.findByRole("region", { name: /This week · Workouts/ });
    expect(week).toHaveTextContent("0 of 4 done");
    expect(within(week).getByText("Next: Pull, Thu, Dec 24.")).toBeInTheDocument();
  });

  it("warns not to miss twice when last week was under goal", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const week = await screen.findByRole("region", { name: /This week · Workouts/ });
    expect(within(week).getByRole("note")).toHaveTextContent("Last week was 1 of 4. Missing once is normal; don't make it two weeks in a row.");
  });

  it("offers a way back for a workout missed this week", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const back = await screen.findByRole("region", { name: /Get back on track/ });
    expect(within(back).getByText("Missed Legs")).toBeInTheDocument();
    expect(back).toHaveTextContent("Fri, Dec 25 is free: move it there, or do a shorter version.");
  });

  it("puts a trend that fell below the usual range under Slipping, with its numbers", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const slipping = await screen.findByRole("region", { name: /Trends · Slipping/ });
    const workouts = within(slipping).getByRole("region", { name: "Workouts done" });
    expect(workouts).toHaveTextContent("Last 2 weeks 1 a week, usual 4");
  });

  it("folds steady trends and those without enough data away", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const folded = await screen.findByText(/Steady and not enough data/);
    expect(folded.closest("details")).not.toHaveAttribute("open");
  });

  it("leaves Focus and Sleep off Home", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    await screen.findByRole("region", { name: /Trends · Slipping/ });
    expect(screen.queryByText(/Deep work|Sleep/i)).not.toBeInTheDocument();
  });
});
