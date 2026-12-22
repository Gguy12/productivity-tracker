// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SCHEDULE } from "../../core/schedule";
import type { BoardDay, WeekBoardView } from "../../core/week-board";
import { WeekBoard } from "./WeekBoard";

const blank = (date: string, isToday = false): BoardDay => ({ date, isToday, planned: [], unplannedLifts: [], cardio: [], events: [], slots: [] });

const VIEW: WeekBoardView = {
  weekStart: "2026-12-20",
  today: "2026-12-24",
  timeZone: "UTC",
  calendar: "connected",
  days: [
    blank("2026-12-20"),
    { ...blank("2026-12-21"), planned: [{ workoutName: "Push", status: "done", exercises: [] }] },
    { ...blank("2026-12-22"), planned: [{ workoutName: "Legs", status: "missed", exercises: [] }] },
    { ...blank("2026-12-23"), cardio: [{ sport: "RUN", durationMin: 30 }] },
    {
      ...blank("2026-12-24", true),
      planned: [
        {
          workoutName: "Pull",
          status: "planned",
          exercises: [
            { name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }, { reps: 8, weightKg: 10 }, { reps: 7, weightKg: 10 }] },
            { name: "Chest Supported Row", sets: [{ reps: 10, weightKg: 44 }, { reps: null, weightKg: 44 }] },
          ],
        },
      ],
      events: [{ id: "e1", title: "Standup", startUtc: "2026-12-24T09:00:00.000Z", endUtc: "2026-12-24T10:00:00.000Z", fromApp: false }],
      slots: [{ kind: "lift", title: "Pull", date: "2026-12-24", startUtc: "2026-12-24T17:00:00.000Z", endUtc: "2026-12-24T18:15:00.000Z" }],
    },
    blank("2026-12-25"),
    {
      ...blank("2026-12-26"),
      planned: [{ workoutName: "Legs", status: "planned", exercises: [] }],
      events: [{ id: "app-1", title: "Legs", startUtc: "2026-12-26T07:00:00.000Z", endUtc: "2026-12-26T08:15:00.000Z", fromApp: true }],
    },
  ],
};

function serve(view: WeekBoardView | "fail" = VIEW) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.startsWith("/api/v1/week/board") && view !== "fail") {
      const asked = new URL(url, "http://x").searchParams.get("week");
      return Promise.resolve(new Response(JSON.stringify(asked === null ? view : { ...view, weekStart: asked, days: view.days.map((d) => ({ ...d, isToday: false })) })));
    }
    if (url === "/api/v1/calendar/events" && init?.method === "POST") return Promise.resolve(new Response(JSON.stringify({ id: "new", link: null }), { status: 201 }));
    if (url.startsWith("/api/v1/calendar/events/") && init?.method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
    if (url === "/api/v1/schedule") return Promise.resolve(new Response(init?.method === "PUT" ? (init.body as string) : JSON.stringify(DEFAULT_SCHEDULE)));
    if (url === "/api/v1/calendar/auto-sync" && init?.method === "POST") {
      return Promise.resolve(new Response(JSON.stringify({ status: "done", added: 3, moved: 0, removed: 0, noRoom: 0 })));
    }
    return Promise.resolve(new Response("{}", { status: 500 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("WeekBoard", () => {
  it("says it is loading", () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockReturnValue(new Promise(() => {})));
    render(<WeekBoard />);
    expect(screen.getByText("Loading week…")).toBeInTheDocument();
  });

  it("offers a retry when the week fails to load", async () => {
    serve("fail");
    render(<WeekBoard />);
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("shows the 7 days, Sunday first, with today open", async () => {
    serve();
    render(<WeekBoard />);
    const days = within(await screen.findByRole("group", { name: "Days" })).getAllByRole("button");
    expect(days.map((d) => d.textContent.slice(0, 3))).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(days[4]).toHaveAttribute("aria-pressed", "true");
    const detail = screen.getByRole("region", { name: /Thu, Dec 24/ });
    expect(detail).toHaveTextContent("Pull");
  });

  it("lists only training, not the rest of the owner's calendar", async () => {
    serve();
    render(<WeekBoard />);
    expect(await screen.findByRole("region", { name: /Thu, Dec 24/ })).not.toHaveTextContent("Standup");
    await userEvent.click(screen.getByRole("button", { name: /Sat/ }));
    expect(within(screen.getByRole("list", { name: "Calendar" })).getByText("Legs")).toBeInTheDocument();
  });

  it("opens another day on a tap", async () => {
    serve();
    render(<WeekBoard />);
    await userEvent.click(await screen.findByRole("button", { name: /Tue/ }));
    expect(screen.getByRole("region", { name: /Tue, Dec 22/ })).toHaveTextContent("Legs: missed");
  });

  it("adds a planned workout to the calendar only after confirming the exact time", async () => {
    const fetchMock = serve();
    render(<WeekBoard />);
    await userEvent.click(await screen.findByRole("button", { name: "Add Pull to calendar" }));
    expect(screen.getByText(/Thu, Dec 24, 17:00–18:15/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Add this event" }));
    const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    const body = post?.[1]?.body;
    expect(JSON.parse(typeof body === "string" ? body : "null")).toEqual({ title: "Pull", startUtc: "2026-12-24T17:00:00.000Z", endUtc: "2026-12-24T18:15:00.000Z", confirmed: true });
  });

  it("lists what LiftTrack plans for each workout", async () => {
    serve();
    render(<WeekBoard />);
    const list = await screen.findByRole("list", { name: "Pull exercises" });
    expect(list).toHaveTextContent("Pull-up 3 sets · 8, 8, 7 reps · 10 kg");
    expect(list).toHaveTextContent("Chest Supported Row 2 sets · 10, – reps · 44 kg");
  });

  it("lets the owner pick another time before adding, and names an event it clashes with", async () => {
    const fetchMock = serve();
    render(<WeekBoard />);
    const time = await screen.findByLabelText("Time for Pull");
    fireEvent.change(time, { target: { value: "09:30" } });
    expect(screen.getByText("Clashes with Standup.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add Pull to calendar" }));
    await userEvent.click(screen.getByRole("button", { name: "Add this event" }));
    const post = fetchMock.mock.calls.find(([url, init]) => url === "/api/v1/calendar/events" && init?.method === "POST");
    expect(JSON.parse(post?.[1]?.body as string)).toMatchObject({ startUtc: "2026-12-24T09:30:00.000Z", endUtc: "2026-12-24T10:45:00.000Z" });
  });

  it("saves a usual time for a workout", async () => {
    const fetchMock = serve();
    render(<WeekBoard />);
    const usual = await screen.findByLabelText("Usual time for Pull");
    await userEvent.type(usual, "18:00");
    await userEvent.tab();
    const put = fetchMock.mock.calls.find(([url, init]) => url === "/api/v1/schedule" && init?.method === "PUT");
    expect(JSON.parse(put?.[1]?.body as string)).toMatchObject({ workoutTimes: { Pull: 18 * 60 } });
  });

  it("removes an event the app added only after confirming, and offers no removal for the owner's own events", async () => {
    const own = { id: "own-1", title: "Pull", startUtc: "2026-12-24T17:00:00.000Z", endUtc: "2026-12-24T18:00:00.000Z", fromApp: false };
    const fetchMock = serve({ ...VIEW, days: VIEW.days.map((d) => (d.isToday ? { ...d, events: [own], slots: [] } : d)) });
    render(<WeekBoard />);
    expect(await screen.findByRole("list", { name: "Calendar" })).toHaveTextContent("17:00–18:00 Pull");
    expect(screen.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Sat/ }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Legs from calendar" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove this event" }));
    expect(fetchMock.mock.calls.some(([url, init]) => url === "/api/v1/calendar/events/app-1" && init?.method === "DELETE")).toBe(true);
  });

  it("switches to next week", async () => {
    const fetchMock = serve();
    render(<WeekBoard />);
    await userEvent.click(await screen.findByRole("button", { name: "Next week" }));
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/v1/week/board?week=2026-12-27")).toBe(true);
  });

  it("points to connecting the calendar when it isn't", async () => {
    serve({ ...VIEW, calendar: "not-connected" });
    render(<WeekBoard />);
    expect(await screen.findByRole("link", { name: "Connect Google Calendar" })).toHaveAttribute("href", "/api/v1/auth/google/calendar");
  });

  it("adds LiftTrack workouts to the calendar once switched on", async () => {
    const fetchMock = serve();
    render(<WeekBoard />);
    await userEvent.click(await screen.findByRole("checkbox", { name: "Add my LiftTrack workouts to Google Calendar automatically" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Calendar updated: 3 added.");
    const put = fetchMock.mock.calls.find(([url, init]) => url === "/api/v1/schedule" && init?.method === "PUT");
    expect(JSON.parse(put?.[1]?.body as string)).toMatchObject({ calendarAutoAdd: true });
  });
});
