// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CardioSession } from "../../core/heart";
import type { HeartView } from "../../core/heart-view";
import { HeartScreen } from "./HeartScreen";

const NOW = new Date("2026-12-21T09:00:00Z");

function session(
  activityId: string,
  date: string,
  overrides: Partial<CardioSession> = {},
): CardioSession {
  return {
    activityId,
    date,
    sport: "RUN",
    durationSec: 2400,
    distanceM: 8000,
    avgHrBpm: 140,
    zone12Sec: 2300,
    zone3Sec: 100,
    zone45Sec: 0,
    efficiencyFactor: 1.43,
    decouplingPct: 3.2,
    tags: [],
    ...overrides,
  };
}

const view: HeartView = {
  today: "2026-12-21",
  sessions: [
    session("1", "2026-12-07"),
    session("2", "2026-12-14", { efficiencyFactor: 1.5, decouplingPct: 6.1 }),
    session("3", "2026-12-16", {
      sport: "SWIM",
      durationSec: 1800,
      distanceM: 1000,
      efficiencyFactor: null,
      decouplingPct: null,
      tags: ["drill"],
    }),
    session("4", "2026-12-18", { avgHrBpm: 250 }),
  ],
  recovery: [{ date: "2026-12-20", hrvMs: 60, restingHrBpm: 48 }],
  liftDates: ["2026-12-14"],
  garminSyncedAtUtc: "2026-12-21T06:00:00Z",
};

function serve(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify(body), { status })),
    ),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("HeartScreen", () => {
  it("says how old the Garmin data is", async () => {
    serve(view);
    render(<HeartScreen now={NOW} />);
    expect(
      await screen.findByText("Garmin synced 3 hours ago."),
    ).toBeInTheDocument();
  });

  it("shows the 4-week efficiency average and how many steady runs stayed under the drift line", async () => {
    serve(view);
    render(<HeartScreen now={NOW} />);
    expect(await screen.findByRole("definition")).toHaveTextContent("1.47");
    expect(
      screen.getByText(/of 2 steady runs stayed under 5% drift/),
    ).toBeInTheDocument();
  });

  it("leaves impossible sessions out and says why", async () => {
    serve(view);
    render(<HeartScreen now={NOW} />);
    expect(
      await screen.findByText(/Average heart rate 250 bpm/),
    ).toBeInTheDocument();
  });

  it("shows swims with pace per 100 m and drill tags, and hides run charts when Swim is picked", async () => {
    serve(view);
    render(<HeartScreen now={NOW} />);
    await userEvent.click(await screen.findByRole("button", { name: "Swim" }));
    expect(screen.getByRole("cell", { name: "3:00" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "drill" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /Efficiency/ }),
    ).not.toBeInTheDocument();
  });

  it("explains the setup before the first sync", async () => {
    serve({
      ...view,
      sessions: [],
      recovery: [],
      liftDates: [],
      garminSyncedAtUtc: null,
    });
    render(<HeartScreen now={NOW} />);
    expect(await screen.findByText(/No Garmin data yet/)).toBeInTheDocument();
    expect(screen.getByText("Garmin has not synced yet.")).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    serve({ error: "down" }, 500);
    render(<HeartScreen now={NOW} />);
    expect(
      await screen.findByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });

  it("shows a loading message first", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() => new Promise(() => {})),
    );
    render(<HeartScreen now={NOW} />);
    expect(screen.getByText("Loading heart data…")).toBeInTheDocument();
  });
});
