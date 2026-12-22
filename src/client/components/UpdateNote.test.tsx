// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UpdateNote } from "./UpdateNote";

const NOW = Date.parse("2026-12-24T09:00:00Z");
const nowMs = () => NOW;
const done = (liftTrack: "fresh" | "synced" | "not-connected" | "expired" | "failed") => ({
  kind: "done" as const,
  result: { liftTrack, liftTrackSyncedAtUtc: "2026-12-24T08:58:00Z", garminSyncedAtUtc: "2026-12-24T07:00:00Z" },
});

afterEach(cleanup);

describe("UpdateNote", () => {
  it("says it is updating while the app pulls fresh data", () => {
    render(<UpdateNote state={{ kind: "updating" }} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("Updating…");
  });

  it("says when each source last updated", () => {
    render(<UpdateNote state={done("synced")} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("Updated. LiftTrack 2 minutes ago, Garmin 2 hours ago.");
  });

  it("points to Account when LiftTrack needs connecting again", () => {
    render(<UpdateNote state={done("expired")} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("LiftTrack needs connecting again in Account, Garmin 2 hours ago.");
  });

  it("says the LiftTrack sync is failing, and since when", () => {
    render(<UpdateNote state={{ kind: "done", result: { ...done("failed").result, liftTrackSyncedAtUtc: "2026-12-24T01:00:00Z" } }} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("LiftTrack sync is failing, last update 8 hours ago, Garmin 2 hours ago.");
  });

  it("says LiftTrack isn't connected, and that Garmin has never synced", () => {
    render(<UpdateNote state={{ kind: "done", result: { liftTrack: "not-connected", liftTrackSyncedAtUtc: null, garminSyncedAtUtc: null } }} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("LiftTrack not connected, Garmin never synced.");
  });

  it("says the update failed and the data shown is the saved data", () => {
    render(<UpdateNote state={{ kind: "failed" }} nowMs={nowMs} />);
    expect(screen.getByRole("status")).toHaveTextContent("Couldn't update. Showing saved data.");
  });

  it("shows nothing outside the app shell", () => {
    const { container } = render(<UpdateNote state={{ kind: "idle" }} nowMs={nowMs} />);
    expect(container).toBeEmptyDOMElement();
  });
});
