// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SCHEDULE } from "../../core/schedule";
import { ScheduleCard } from "./ScheduleCard";

function serve(status = 200) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "/api/v1/schedule" && (init?.method ?? "GET") === "GET") {
      return Promise.resolve(new Response(JSON.stringify(DEFAULT_SCHEDULE), { status }));
    }
    return Promise.resolve(new Response(typeof init?.body === "string" ? init.body : "{}", { status: 200 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const puts = (fetchMock: ReturnType<typeof serve>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(typeof init?.body === "string" ? init.body : "null") as unknown);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ScheduleCard", () => {
  it("says it is loading", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<ScheduleCard />);
    expect(screen.getByText("Loading update times…")).toBeInTheDocument();
  });

  it("offers a retry when the times fail to load", async () => {
    serve(500);
    render(<ScheduleCard />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows the current times", async () => {
    serve();
    render(<ScheduleCard />);
    expect(await screen.findByLabelText("Pull LiftTrack every")).toHaveValue("3");
    expect(screen.getByLabelText("Sync Garmin every")).toHaveValue("2");
    expect(screen.getByLabelText("Weigh-in reminder at")).toHaveValue("8");
    expect(screen.getByLabelText("Kickoff reminder day")).toHaveValue("saturday");
  });

  it("saves a change at once", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await userEvent.selectOptions(await screen.findByLabelText("Pull LiftTrack every"), "6");
    await userEvent.selectOptions(screen.getByLabelText("Wrap-Up reminder at"), "16");
    expect(puts(fetchMock).at(-1)).toEqual({
      ...DEFAULT_SCHEDULE,
      liftTrackEveryHours: 6,
      reminderTimes: { ...DEFAULT_SCHEDULE.reminderTimes, "week-end": { hour: 16, weekday: "friday" } },
    });
  });
});
