// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

beforeEach(() => {
  window.location.hash = "";
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("App navigation", () => {
  it("opens on Overview and marks it as the current tab", () => {
    render(<App />);
    const overviewLinks = screen.getAllByRole("link", { name: "Overview" });
    for (const link of overviewLinks)
      expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Loading today…")).toBeInTheDocument();
  });

  it("switches to another tab and marks it as current", async () => {
    render(<App />);
    const [firstHeartLink] = screen.getAllByRole("link", { name: "Heart" });
    if (firstHeartLink === undefined) throw new Error("No Heart link");
    await userEvent.click(firstHeartLink);
    expect(screen.getByText("Loading heart data…")).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Heart" }))
      expect(link).toHaveAttribute("aria-current", "page");
  });

  it("opens the tab named in the address", () => {
    window.location.hash = "#heart";
    render(<App />);
    expect(screen.getByText("Loading heart data…")).toBeInTheDocument();
  });

  it("falls back to Overview for an unknown address", () => {
    window.location.hash = "#nothing";
    render(<App />);
    expect(screen.getByText("Loading today…")).toBeInTheDocument();
  });

  it("opens the account screen from the account link", async () => {
    render(<App />);
    const [accountLink] = screen.getAllByRole("link", { name: "Account" });
    if (accountLink === undefined) throw new Error("No Account link");
    await userEvent.click(accountLink);
    expect(
      screen.getByRole("heading", { level: 1, name: "Account" }),
    ).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Overview" }))
      expect(link).not.toHaveAttribute("aria-current");
  });
});

describe("App keyboard shortcuts", () => {
  it("switches tabs with the number keys", async () => {
    render(<App />);
    await userEvent.keyboard("3");
    expect(window.location.hash).toBe("#heart");
    expect(await screen.findByText("Loading heart data…")).toBeInTheDocument();
  });

  it("opens Overview from another tab with C", async () => {
    window.location.hash = "#lifts";
    render(<App />);
    await userEvent.keyboard("c");
    expect(window.location.hash).toBe("#checkin");
    expect(await screen.findByText("Loading today…")).toBeInTheDocument();
  });
});

describe("App sidebar", () => {
  it("collapses to icons and remembers it on this device", async () => {
    render(<App />);
    const main = screen.getByRole("navigation", { name: "Main" });
    await userEvent.click(
      within(main).getByRole("button", { name: "Collapse menu" }),
    );
    expect(within(main).queryByText("Overview")).not.toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Overview" }),
    ).toBeInTheDocument();
    cleanup();
    render(<App />);
    expect(
      screen.getByRole("button", { name: "Expand menu" }),
    ).toBeInTheDocument();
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
