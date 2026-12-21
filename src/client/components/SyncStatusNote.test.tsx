// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyncStatusNote } from "./SyncStatusNote";

const NOW_MS = Date.parse("2026-12-21T12:00:00.000Z");
const nowMs = () => NOW_MS;

function serve(response: Response) {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(response));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SyncStatusNote", () => {
  it("shows how long ago each source last sent data", async () => {
    serve(
      new Response(
        JSON.stringify({
          garminSyncedAtUtc: "2026-12-21T09:00:00.000Z",
          liftsImportedAtUtc: "2026-12-19T12:00:00.000Z",
        }),
      ),
    );
    render(<SyncStatusNote nowMs={nowMs} />);
    expect(await screen.findByText("3 hours ago")).toBeInTheDocument();
    expect(screen.getByText("2 days ago")).toBeInTheDocument();
  });

  it("says never for a source that has not sent anything", async () => {
    serve(
      new Response(
        JSON.stringify({ garminSyncedAtUtc: null, liftsImportedAtUtc: null }),
      ),
    );
    render(<SyncStatusNote nowMs={nowMs} />);
    expect(await screen.findAllByText("never")).toHaveLength(2);
  });

  it("says the status is unavailable when the request fails", async () => {
    serve(new Response("{}", { status: 500 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<SyncStatusNote nowMs={nowMs} />);
    expect(
      await screen.findByText("Sync status unavailable"),
    ).toBeInTheDocument();
  });
});
