// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TodayView } from "../../core/today";
import { TodayScreen } from "./TodayScreen";

const now = new Date("2026-12-21T09:00:00Z");

const readyView: TodayView = {
  date: "2026-12-21",
  workout: {
    name: "Upper body strength",
    exercises: [
      { name: "Bench press", sets: 4, reps: 6, weightKg: 70 },
      { name: "Pull-up", sets: 3, reps: 8, weightKg: null },
    ],
  },
  recovery: { sleepDurationSec: 7 * 3600 + 20 * 60, restingHeartRateBpm: 52 },
  syncedAt: "2026-12-21T07:00:00.000Z",
};

function respondWith(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("TodayScreen", () => {
  it("says it is loading while today's data is on its way", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<TodayScreen />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading today");
  });

  it("shows today's workout as the main answer, with sets, reps and weight", async () => {
    fetchMock.mockReturnValue(respondWith(readyView));
    render(<TodayScreen />);
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Upper body strength",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("4 × 6 at 70 kg")).toBeInTheDocument();
    expect(screen.getByText("3 × 8, body weight")).toBeInTheDocument();
  });

  it("shows last night's sleep and resting heart rate with units", async () => {
    fetchMock.mockReturnValue(respondWith(readyView));
    render(<TodayScreen />);
    expect(await screen.findByText("7 h 20 min")).toBeInTheDocument();
    expect(screen.getByText("52 bpm")).toBeInTheDocument();
  });

  it("shows missing recovery numbers as missing instead of guessing", async () => {
    fetchMock.mockReturnValue(
      respondWith({
        ...readyView,
        recovery: { sleepDurationSec: null, restingHeartRateBpm: null },
      }),
    );
    render(<TodayScreen />);
    expect(await screen.findAllByText("Missing")).toHaveLength(2);
  });

  it("says recovery data is missing when there is none at all", async () => {
    fetchMock.mockReturnValue(respondWith({ ...readyView, recovery: null }));
    render(<TodayScreen />);
    expect(
      await screen.findByText("No recovery data for last night."),
    ).toBeInTheDocument();
  });

  it("calls a day with nothing planned a rest day and says what to do", async () => {
    fetchMock.mockReturnValue(respondWith({ ...readyView, workout: null }));
    render(<TodayScreen />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Rest day" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Nothing planned today/)).toBeInTheDocument();
  });

  it("warns when the data is more than a day old, and says how old", async () => {
    fetchMock.mockReturnValue(
      respondWith({ ...readyView, syncedAt: "2026-12-19T08:00:00.000Z" }),
    );
    render(<TodayScreen />);
    expect(
      await screen.findByText("Out of date: last synced 2 days ago."),
    ).toBeInTheDocument();
  });

  it("does not warn when the data is fresh", async () => {
    fetchMock.mockReturnValue(respondWith(readyView));
    render(<TodayScreen />);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByText(/Out of date/)).not.toBeInTheDocument();
  });

  it("shows an error with a retry button when the server fails, and recovers on retry", async () => {
    fetchMock
      .mockReturnValueOnce(respondWith({ error: "boom" }, 500))
      .mockReturnValueOnce(respondWith(readyView));
    render(<TodayScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load today",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Upper body strength",
      }),
    ).toBeInTheDocument();
  });

  it("shows an error when the server sends data in the wrong shape", async () => {
    fetchMock.mockReturnValue(respondWith({ date: "today" }));
    render(<TodayScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load today",
    );
  });

  it("shows an error when the network is down", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    render(<TodayScreen />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load today",
    );
  });
});
