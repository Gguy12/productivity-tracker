// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CalendarWeek } from "../../core/calendar-view";
import { CalendarCard } from "./CalendarCard";

const connected: CalendarWeek = {
  status: "connected",
  timeZone: "Asia/Jerusalem",
  events: [
    {
      title: "Team meeting",
      startUtc: "2026-12-22T06:00:00.000Z",
      endUtc: "2026-12-22T15:00:00.000Z",
    },
  ],
  unreadableEvents: 0,
  suggestions: [
    {
      kind: "lift",
      title: "Lift",
      date: "2026-12-22",
      startUtc: "2026-12-22T15:30:00.000Z",
      endUtc: "2026-12-22T16:45:00.000Z",
    },
  ],
  targetsFromPlan: true,
};

function serve(
  week: unknown,
  insert: { status: number; body: unknown } = {
    status: 201,
    body: { id: "e1", link: null },
  },
) {
  const fetchMock = vi.fn<typeof fetch>((_input, init) =>
    Promise.resolve(
      init?.method === "POST"
        ? new Response(JSON.stringify(insert.body), { status: insert.status })
        : new Response(JSON.stringify(week)),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const posts = (fetchMock: ReturnType<typeof serve>) =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === "POST");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CalendarCard", () => {
  it("offers to connect when no calendar is linked", async () => {
    serve({ status: "not-connected" });
    render(<CalendarCard linkFailed={false} />);
    expect(
      await screen.findByRole("link", { name: "Connect Google Calendar" }),
    ).toHaveAttribute("href", "/api/v1/auth/google/calendar");
  });

  it("asks to connect again when access expired", async () => {
    serve({ status: "expired" });
    render(<CalendarCard linkFailed={false} />);
    expect(
      await screen.findByRole("link", { name: "Connect again" }),
    ).toBeInTheDocument();
  });

  it("shows suggestions in the owner's time zone", async () => {
    serve(connected);
    render(<CalendarCard linkFailed={false} />);
    expect(
      await screen.findByText("Tue, Dec 22, 17:30–18:45"),
    ).toBeInTheDocument();
  });

  it("adds an event only after the exact event is confirmed", async () => {
    const fetchMock = serve(connected);
    render(<CalendarCard linkFailed={false} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add…" }));
    expect(
      screen.getByText(/to your main Google Calendar\?/),
    ).toHaveTextContent(
      "Add “Lift” on Tue, Dec 22, 17:30–18:45 to your main Google Calendar?",
    );
    expect(posts(fetchMock)).toHaveLength(0);

    await userEvent.click(
      screen.getByRole("button", { name: "Add this event" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Added");
    expect(posts(fetchMock)).toHaveLength(1);
    const body = posts(fetchMock)[0]?.[1]?.body;
    expect(JSON.parse(typeof body === "string" ? body : "null")).toEqual({
      title: "Lift",
      startUtc: "2026-12-22T15:30:00.000Z",
      endUtc: "2026-12-22T16:45:00.000Z",
      confirmed: true,
    });
  });

  it("adds nothing when the owner cancels", async () => {
    const fetchMock = serve(connected);
    render(<CalendarCard linkFailed={false} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add…" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(posts(fetchMock)).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Add…" })).toBeInTheDocument();
  });

  it("shows why Google refused the event", async () => {
    serve(connected, {
      status: 502,
      body: { error: "Google Calendar refused the event" },
    });
    render(<CalendarCard linkFailed={false} />);
    await userEvent.click(await screen.findByRole("button", { name: "Add…" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Add this event" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Google Calendar refused the event",
    );
  });

  it("says when linking failed", async () => {
    serve({ status: "not-connected" });
    render(<CalendarCard linkFailed />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Connecting the calendar didn't work",
    );
  });
});
