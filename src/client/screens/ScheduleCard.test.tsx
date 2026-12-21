// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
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

  it("sends the weigh-in on arriving at a place pasted from Google Maps instead of at its hour", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    await userEvent.click(within(screen.getByRole("group", { name: "Weigh-in reminder comes" })).getByRole("button", { name: "Near a place" }));
    await userEvent.type(screen.getByLabelText("Weigh-in reminder place: Google Maps link or coordinates"), "32.0853, 34.7818");
    await userEvent.click(screen.getByRole("button", { name: "Set place" }));

    expect(puts(fetchMock).at(-1)).toEqual({ ...DEFAULT_SCHEDULE, reminderPlaces: { "weigh-in": { label: "the pinned place", lat: 32.0853, lng: 34.7818 } } });
    expect(screen.getByText(/Within 1 km of the pinned place/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Weigh-in reminder at")).toBeNull();
  });

  it("says when pasted text has no coordinates, and saves nothing", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    const [nearPlace] = screen.getAllByRole("button", { name: "Near a place" });
    await userEvent.click(nearPlace ?? document.body);
    await userEvent.type(screen.getByLabelText(/Weigh-in reminder place/), "my gym");
    await userEvent.click(screen.getByRole("button", { name: "Set place" }));
    expect(screen.getByRole("alert")).toHaveTextContent("No coordinates");
    expect(puts(fetchMock)).toEqual([]);
  });

  it("goes back to the hour when At a time is picked", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    const [nearPlace] = screen.getAllByRole("button", { name: "Near a place" });
    await userEvent.click(nearPlace ?? document.body);
    await userEvent.type(screen.getByLabelText(/Weigh-in reminder place/), "32.0853, 34.7818");
    await userEvent.click(screen.getByRole("button", { name: "Set place" }));
    const [atTime] = screen.getAllByRole("button", { name: "At a time" });
    await userEvent.click(atTime ?? document.body);
    expect(puts(fetchMock).at(-1)).toEqual(DEFAULT_SCHEDULE);
    expect(screen.getByLabelText("Weigh-in reminder at")).toBeInTheDocument();
  });
});
