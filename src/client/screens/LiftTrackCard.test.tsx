// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LiftTrackCard } from "./LiftTrackCard";

const NOW_MS = Date.parse("2026-12-21T12:00:00.000Z");

// A fake API. A route given as a function answers from the current state, so a disconnect can change the status.
function serve(routes: Record<string, unknown>) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const key = `${init?.method ?? "GET"} ${input instanceof Request ? input.url : input.toString()}`;
    if (!(key in routes)) return Promise.resolve(new Response("{}", { status: 500 }));
    const route = routes[key];
    const body: unknown = typeof route === "function" ? (route as () => unknown)() : route;
    return Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status: body === null ? 204 : 200 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LiftTrackCard", () => {
  it("offers to connect when LiftTrack isn't linked", async () => {
    serve({ "GET /api/v1/lifttrack/status": { connected: false, linkedAtUtc: null, syncedAtUtc: null } });
    render(<LiftTrackCard nowMs={() => NOW_MS} />);
    expect(await screen.findByRole("link", { name: "Connect LiftTrack" })).toHaveAttribute("href", "/api/v1/auth/lifttrack");
  });

  it("shows when it last synced and syncs on request", async () => {
    serve({
      "GET /api/v1/lifttrack/status": { connected: true, linkedAtUtc: "2026-12-20T10:00:00.000Z", syncedAtUtc: "2026-12-21T09:00:00.000Z" },
      "POST /api/v1/lifttrack/sync": { status: "synced", newSessions: 2, scheduled: 5 },
    });
    render(<LiftTrackCard nowMs={() => NOW_MS} />);
    expect(await screen.findByText(/Synced 3 hours ago/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await screen.findByText("2 new sessions")).toBeInTheDocument();
  });

  it("asks to connect again when the link expired", async () => {
    serve({
      "GET /api/v1/lifttrack/status": { connected: true, linkedAtUtc: "2026-12-20T10:00:00.000Z", syncedAtUtc: null },
      "POST /api/v1/lifttrack/sync": { status: "expired", detail: "token endpoint answered 400" },
    });
    render(<LiftTrackCard nowMs={() => NOW_MS} />);
    await userEvent.click(await screen.findByRole("button", { name: "Sync now" }));
    expect(await screen.findByText(/LiftTrack ended the link/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Connect again" })).toHaveAttribute("href", "/api/v1/auth/lifttrack");
  });

  it("disconnects", async () => {
    let connected = true;
    serve({
      "GET /api/v1/lifttrack/status": () => ({ connected, linkedAtUtc: null, syncedAtUtc: null }),
      "DELETE /api/v1/lifttrack/link": () => {
        connected = false;
        return null;
      },
    });
    render(<LiftTrackCard nowMs={() => NOW_MS} />);
    await userEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    expect(await screen.findByRole("link", { name: "Connect LiftTrack" })).toBeInTheDocument();
  });

  it("offers a retry when the status can't load", async () => {
    serve({});
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<LiftTrackCard nowMs={() => NOW_MS} />);
    expect(await screen.findByRole("button", { name: /try again/i })).toBeInTheDocument();
  });
});
