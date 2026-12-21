// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  window.location.hash = "";
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App navigation", () => {
  it("opens on Overview and marks it as the current tab", () => {
    render(<App />);
    const overviewLinks = screen.getAllByRole("link", { name: "Overview" });
    for (const link of overviewLinks) expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("status")).toHaveTextContent("Loading today");
  });

  it("switches to another tab and says when that screen is not built yet", async () => {
    render(<App />);
    const [firstLiftsLink] = screen.getAllByRole("link", { name: "Lifts" });
    if (firstLiftsLink === undefined) throw new Error("No Lifts link");
    await userEvent.click(firstLiftsLink);
    expect(screen.getByRole("heading", { level: 1, name: "Lift progress" })).toBeInTheDocument();
    expect(screen.getByText(/Not built yet/)).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Lifts" })) expect(link).toHaveAttribute("aria-current", "page");
  });

  it("opens the tab named in the address", () => {
    window.location.hash = "#heart";
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Heart progress" })).toBeInTheDocument();
  });

  it("falls back to Overview for an unknown address", () => {
    window.location.hash = "#nothing";
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading today");
  });

  it("opens the account screen from the account link", async () => {
    render(<App />);
    const [accountLink] = screen.getAllByRole("link", { name: "Account" });
    if (accountLink === undefined) throw new Error("No Account link");
    await userEvent.click(accountLink);
    expect(screen.getByRole("heading", { level: 1, name: "Account" })).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Overview" })) expect(link).not.toHaveAttribute("aria-current");
  });
});
