// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SCHEDULE, type Schedule } from "../../core/schedule";
import { ScheduleCard } from "./ScheduleCard";

const GYM_SEARCH = { places: [{ lat: 32.0861, lng: 34.7892, name: "Example Gym", address: "Example Gym, Example Street" }] };

function serve(schedule: Schedule = DEFAULT_SCHEDULE, status = 200) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "/api/v1/schedule" && (init?.method ?? "GET") === "GET") {
      return Promise.resolve(new Response(JSON.stringify(schedule), { status }));
    }
    if (url.startsWith("/api/v1/places/search")) {
      return Promise.resolve(new Response(JSON.stringify(url.includes("nowhere") ? { places: [] } : GYM_SEARCH)));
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
    serve(DEFAULT_SCHEDULE, 500);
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

  it("picks the weigh-in place from a map search, and keeps the hour off", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    await userEvent.click(within(screen.getByRole("group", { name: "Weigh-in reminder comes" })).getByRole("button", { name: "Near a place" }));
    const dialog = screen.getByRole("dialog", { name: /Weigh-in reminder/ });
    await userEvent.type(within(dialog).getByLabelText("Search for a place"), "example gym");
    await userEvent.click(within(dialog).getByRole("button", { name: "Search" }));
    await userEvent.click(await within(dialog).findByRole("button", { name: /Example Gym/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Use this place" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(puts(fetchMock).at(-1)).toEqual({
      ...DEFAULT_SCHEDULE,
      reminderPlaces: { "weigh-in": { label: "Example Gym", lat: 32.0861, lng: 34.7892, fromHour: 0, toHour: 24 } },
    });
    expect(screen.getByText(/Within 1 km of Example Gym/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Weigh-in reminder at")).toBeNull();
  });

  it("jumps to coordinates pasted into the map search", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    await userEvent.click(within(screen.getByRole("group", { name: "Weigh-in reminder comes" })).getByRole("button", { name: "Near a place" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Search for a place"), "32.0853, 34.7818");
    await userEvent.click(within(dialog).getByRole("button", { name: "Search" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Use this place" }));
    expect(puts(fetchMock).at(-1)).toMatchObject({ reminderPlaces: { "weigh-in": { lat: 32.0853, lng: 34.7818 } } });
  });

  it("says when the search finds nothing, and saves nothing on cancel", async () => {
    const fetchMock = serve();
    render(<ScheduleCard />);
    await screen.findByLabelText("Weigh-in reminder at");
    await userEvent.click(within(screen.getByRole("group", { name: "Weigh-in reminder comes" })).getByRole("button", { name: "Near a place" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("Search for a place"), "nowhere");
    await userEvent.click(within(dialog).getByRole("button", { name: "Search" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Nothing found");
    expect(within(dialog).getByRole("button", { name: "Use this place" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(puts(fetchMock)).toEqual([]);
  });

  it("limits a place reminder to the hours chosen", async () => {
    const fetchMock = serve({ ...DEFAULT_SCHEDULE, reminderPlaces: { "weigh-in": { label: "Home", lat: 32, lng: 34, fromHour: 0, toHour: 24 } } });
    render(<ScheduleCard />);
    await userEvent.selectOptions(await screen.findByLabelText("Weigh-in reminder from"), "6");
    await userEvent.selectOptions(screen.getByLabelText("Weigh-in reminder until"), "10");
    expect(puts(fetchMock).at(-1)).toMatchObject({ reminderPlaces: { "weigh-in": { fromHour: 6, toHour: 10 } } });
  });

  it("goes back to the hour when At a time is picked", async () => {
    const fetchMock = serve({ ...DEFAULT_SCHEDULE, reminderPlaces: { "weigh-in": { label: "Home", lat: 32, lng: 34, fromHour: 0, toHour: 24 } } });
    render(<ScheduleCard />);
    await userEvent.click(within(await screen.findByRole("group", { name: "Weigh-in reminder comes" })).getByRole("button", { name: "At a time" }));
    expect(puts(fetchMock).at(-1)).toEqual(DEFAULT_SCHEDULE);
    expect(screen.getByLabelText("Weigh-in reminder at")).toBeInTheDocument();
  });
});
