// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyPlan } from "../../core/week";
import { EMPTY, serveHome as serve, SLIPPING } from "./home/home-test-data";
import { HomeScreen } from "./HomeScreen";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HomeScreen", () => {
  it("says it is loading the week", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<HomeScreen />);
    expect(screen.getByText("Loading week…")).toBeInTheDocument();
  });

  it("offers a retry when the week fails to load", async () => {
    const fetchMock = serve("fail");
    render(<HomeScreen />);
    const alert = await screen.findByText("Couldn't load your week.");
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

  it("lists the goals this week is behind on, with the numbers", async () => {
    serve({ ...SLIPPING, plan: { ...emptyPlan("2026-12-20", { liftingSessions: 4, cardioSessions: 0, deepWorkBlocks: 10 }) }, deepWorkBlocksThisWeek: 2 });
    render(<HomeScreen />);
    const focus = await screen.findByRole("region", { name: /Focus on/ });
    const items = within(focus).getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Lifting sessions");
    expect(items[0]).toHaveTextContent("0 of 4 done, 3 days left.");
    expect(focus).toHaveTextContent("Deep work blocks");
  });

  it("says so when nothing is behind", async () => {
    serve({ ...SLIPPING, plan: emptyPlan("2026-12-20", { liftingSessions: 0, cardioSessions: 0, deepWorkBlocks: 0 }) });
    render(<HomeScreen />);
    const focus = await screen.findByRole("region", { name: /Focus on/ });
    expect(focus).toHaveTextContent("Nothing is behind this week.");
  });

  it("links to Kickoff when the week has no plan", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    const focus = await screen.findByRole("region", { name: /Focus on/ });
    expect(within(focus).getByRole("link", { name: /No Kickoff for this week/ })).toHaveAttribute("href", "#kickoff");
  });

  it("keeps strength and other trend charts off Home: they are in Trends", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    await screen.findByRole("region", { name: /Focus on/ });
    expect(screen.queryByRole("region", { name: /Slipping|Exceptional/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/estimated 1RM/)).not.toBeInTheDocument();
  });

  it("leaves Focus and Sleep off Home", async () => {
    serve(SLIPPING);
    render(<HomeScreen />);
    await screen.findByRole("region", { name: /Focus on/ });
    expect(screen.queryByText(/Deep work|Sleep/i)).not.toBeInTheDocument();
  });
});
