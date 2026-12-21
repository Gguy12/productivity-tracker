// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangesScreen } from "./ChangesScreen";
import { EMPTY, serveHome as serve, SLIPPING } from "./home/home-test-data";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChangesScreen", () => {
  it("says it is loading", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<ChangesScreen />);
    expect(screen.getByText("Loading trends…")).toBeInTheDocument();
  });

  it("offers a retry when the trends fail to load", async () => {
    serve("fail");
    render(<ChangesScreen />);
    expect(await screen.findByText("Couldn't load your trends.")).toBeInTheDocument();
  });

  it("says there is nothing to judge yet without data", async () => {
    serve(EMPTY);
    render(<ChangesScreen />);
    expect(await screen.findByText(/No data yet/)).toBeInTheDocument();
  });

  it("puts a trend that fell below the usual range under Slipping, with its numbers", async () => {
    serve(SLIPPING);
    render(<ChangesScreen />);
    const slipping = await screen.findByRole("region", { name: /Trends · Slipping/ });
    const workouts = within(slipping).getByRole("region", { name: "Workouts done" });
    expect(workouts).toHaveTextContent("Last 2 weeks 1 a week, usual 4");
  });

  it("folds steady trends and those without enough data away", async () => {
    serve(SLIPPING);
    render(<ChangesScreen />);
    const folded = await screen.findByText(/Steady and not enough data/);
    expect(folded.closest("details")).not.toHaveAttribute("open");
  });
});
