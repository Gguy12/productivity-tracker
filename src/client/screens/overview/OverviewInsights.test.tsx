// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OverviewView } from "../../../core/overview-view";
import { emptyPlan, weekPlanSchema, withRock } from "../../../core/week";
import { OverviewInsights } from "./OverviewInsights";

const plan = withRock(
  withRock(emptyPlan("2026-12-21"), 0, { text: "Ship the report" }),
  1,
  { text: "Hit 3 lifts", done: true },
);

const view: OverviewView = {
  today: "2026-12-24",
  days: [
    {
      date: "2026-12-22",
      morningProtocolDone: true,
      fuelTargetHit: true,
      deepWorkBlocks: 2,
      bodyweightKg: 70.2,
      hrvMs: null,
    },
    {
      date: "2026-12-23",
      morningProtocolDone: false,
      fuelTargetHit: true,
      deepWorkBlocks: 1,
      bodyweightKg: 70.6,
      hrvMs: null,
    },
    {
      date: "2026-12-24",
      morningProtocolDone: null,
      fuelTargetHit: null,
      deepWorkBlocks: null,
      bodyweightKg: 70.4,
      hrvMs: null,
    },
  ],
  sets: [],
  sessions: [],
  muscleGroups: {},
  plan,
};

function serve(body: unknown, status = 200) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(JSON.stringify(body), { status })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("OverviewInsights", () => {
  it("shows each result with its lead habit, and missing results as missing", async () => {
    serve(view);
    render(<OverviewInsights />);
    const bulk = await screen.findByRole("region", { name: /Lean bulk/ });
    expect(within(bulk).getByText("70.4 kg")).toBeInTheDocument();
    expect(
      within(bulk).getByRole("progressbar", {
        name: "On calorie target this week",
      }),
    ).toHaveAttribute("aria-valuenow", "2");
    expect(
      within(
        screen.getByRole("region", { name: /Strength velocity/ }),
      ).getByText("Missing"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("region", { name: /Deep work/ })).getByText(
        "3 blocks",
      ),
    ).toBeInTheDocument();
  });

  it("ticks a big rock and saves the plan", async () => {
    const fetchMock = serve(view);
    render(<OverviewInsights />);
    await userEvent.click(
      await screen.findByRole("checkbox", { name: /Ship the report/ }),
    );
    expect(
      screen.getByRole("checkbox", { name: /Ship the report/ }),
    ).toBeChecked();
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(put?.[0]).toBe("/api/v1/weeks/2026-12-21/plan");
    const sent = weekPlanSchema.parse(
      JSON.parse(typeof put?.[1]?.body === "string" ? put[1].body : "null"),
    );
    expect(sent.bigRocks[0].done).toBe(true);
  });

  it("asks for a plan when the week has none", async () => {
    serve({ ...view, plan: null });
    render(<OverviewInsights />);
    expect(
      await screen.findByRole("link", { name: "Plan the week" }),
    ).toHaveAttribute("href", "#start");
  });

  it("hides a habit row when its chip is turned off", async () => {
    serve(view);
    render(<OverviewInsights />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Cardio" }),
    );
    expect(
      screen.queryByRole("heading", { name: "Cardio" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Lifts" })).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    serve({ error: "down" }, 500);
    render(<OverviewInsights />);
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
