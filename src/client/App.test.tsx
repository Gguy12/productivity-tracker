// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App navigation", () => {
  it("opens on Home and marks it as the current tab", () => {
    render(<App />);
    for (const link of screen.getAllByRole("link", { name: "Home" })) expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Loading week…")).toBeInTheDocument();
  });

  it("has exactly four tabs: Home, Trends, Week and Productivity", () => {
    render(<App />);
    const tabs = within(screen.getByRole("navigation", { name: "Tabs" })).getAllByRole("link");
    expect(tabs.map((link) => link.textContent)).toEqual(["Home", "Trends", "Week", "Productivity"]);
  });

  it("switches to Trends, which opens on Changes with tabs for Lifts and Heart, and marks it as current", async () => {
    render(<App />);
    const [firstTrendsLink] = screen.getAllByRole("link", { name: "Trends" });
    if (firstTrendsLink === undefined) throw new Error("No Trends link");
    await userEvent.click(firstTrendsLink);
    expect(screen.getByText("Loading trends…")).toBeInTheDocument();
    expect(screen.queryByText("Loading lifts…")).not.toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Trends" })) expect(link).toHaveAttribute("aria-current", "page");
    await userEvent.click(screen.getByRole("link", { name: "Lifts" }));
    expect(screen.getByText("Loading lifts…")).toBeInTheDocument();
    expect(screen.queryByText("Loading heart data…")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Lifts" })).toHaveAttribute("aria-current", "page");
  });

  it("opens Kickoff or Wrap-Up from their addresses, old and new", () => {
    window.location.hash = "#wrapup";
    render(<App />);
    expect(screen.getByRole("link", { name: "Wrap-Up" })).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link", { name: "Week" })) expect(link).toHaveAttribute("aria-current", "page");
    cleanup();
    window.location.hash = "#end";
    render(<App />);
    expect(screen.getByRole("link", { name: "Wrap-Up" })).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link", { name: "Week" })) expect(link).toHaveAttribute("aria-current", "page");
  });

  it("still opens old addresses on the tab that now holds them", () => {
    window.location.hash = "#heart";
    render(<App />);
    expect(screen.getByText("Loading heart data…")).toBeInTheDocument();
  });

  it("falls back to Home for an unknown address", () => {
    window.location.hash = "#nothing";
    render(<App />);
    expect(screen.getByText("Loading week…")).toBeInTheDocument();
  });

  it("opens the account screen from the account link", async () => {
    render(<App />);
    const [accountLink] = screen.getAllByRole("link", { name: "Account" });
    if (accountLink === undefined) throw new Error("No Account link");
    await userEvent.click(accountLink);
    expect(screen.getByRole("heading", { level: 1, name: "Account" })).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Home" })) expect(link).not.toHaveAttribute("aria-current");
  });
});

describe("App keyboard shortcuts", () => {
  it("switches tabs with the number keys", async () => {
    render(<App />);
    await userEvent.keyboard("2");
    expect(window.location.hash).toBe("#trends");
    expect(await screen.findByText("Loading trends…")).toBeInTheDocument();
  });

  it("opens Home from another tab with C", async () => {
    window.location.hash = "#trends";
    render(<App />);
    await userEvent.keyboard("c");
    expect(window.location.hash).toBe("#checkin");
    expect(await screen.findByText("Loading week…")).toBeInTheDocument();
  });
});

describe("App sidebar", () => {
  it("collapses to icons and remembers it on this device", async () => {
    render(<App />);
    const main = screen.getByRole("navigation", { name: "Main" });
    await userEvent.click(within(main).getByRole("button", { name: "Collapse menu" }));
    expect(within(main).queryByText("Home")).not.toBeInTheDocument();
    expect(within(main).getByRole("link", { name: "Home" })).toBeInTheDocument();
    cleanup();
    render(<App />);
    expect(screen.getByRole("button", { name: "Expand menu" })).toBeInTheDocument();
  });

  it("turns on light mode and keeps it for the next visit", async () => {
    render(<App />);
    const main = screen.getByRole("navigation", { name: "Main" });
    const toggle = within(main).getByRole("button", { name: "Light mode" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("theme")).toBe("light");
  });
});
