// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_CHECK_IN, type CheckInView } from "../../core/checkin";
import { pendingPatches } from "../checkin-outbox";
import { CheckInStrip } from "./CheckInStrip";

const view: CheckInView = {
  date: "2026-12-21",
  checkIn: EMPTY_CHECK_IN,
  recovery: {
    hrv7dMs: 58,
    hrvBaselineMs: 62,
    restingHrBpm: 52,
    restingHrBaselineBpm: 51,
  },
};

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function serverWith(initial: CheckInView, putAnswer?: () => Promise<Response>) {
  let saved = { ...initial.checkIn };
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "PUT") {
      if (putAnswer) return putAnswer();
      saved = { ...saved, ...(JSON.parse(init.body as string) as object) };
      return json(saved);
    }
    return json({ ...initial, checkIn: saved });
  });
}

function puts() {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PUT")
    .map(
      ([url, init]) =>
        [url, JSON.parse(init?.body as string) as unknown] as const,
    );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CheckInStrip", () => {
  it("shows loading first", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    render(<CheckInStrip />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading check-in");
  });

  it("hides HRV and resting HR until the owner says how they feel", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    await screen.findByRole("radiogroup", { name: "How do you feel?" });
    expect(screen.getByText("Tap how you feel first")).toBeInTheDocument();
    expect(screen.queryByText("58 ms")).not.toBeInTheDocument();
    expect(screen.queryByText("52 bpm")).not.toBeInTheDocument();
  });

  it("reveals the numbers and the status with its reasons after one tap, and saves the feel", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    await userEvent.click(await screen.findByRole("radio", { name: "4" }));
    expect(screen.getByText("58 ms")).toBeInTheDocument();
    expect(screen.getByText("−6% vs 30-day")).toBeInTheDocument();
    expect(screen.getByText("52 bpm")).toBeInTheDocument();
    expect(screen.getByText("Push")).toBeInTheDocument();
    expect(
      screen.getByText("HRV and resting HR are in your normal range"),
    ).toBeInTheDocument();
    expect(puts()).toEqual([["/api/v1/checkin/2026-12-21", { feel: 4 }]]);
  });

  it("shows the status at once when today's feel is already saved", async () => {
    serverWith({ ...view, checkIn: { ...EMPTY_CHECK_IN, feel: 2 } });
    render(<CheckInStrip />);
    expect(await screen.findByText("Auto-regulate")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "2" })).toBeChecked();
  });

  it("says when recovery numbers are missing instead of guessing", async () => {
    serverWith({
      ...view,
      recovery: {
        hrv7dMs: null,
        hrvBaselineMs: null,
        restingHrBpm: null,
        restingHrBaselineBpm: null,
      },
    });
    render(<CheckInStrip />);
    await userEvent.click(await screen.findByRole("radio", { name: "3" }));
    const hrv = screen.getByRole("group", { name: "7-day HRV" });
    expect(within(hrv).getByText("Missing")).toBeInTheDocument();
    expect(
      screen.getByText(
        "HRV and resting HR are missing, so this is based on feel only",
      ),
    ).toBeInTheDocument();
  });

  it("ticks a keystone in one tap", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    const button = await screen.findByRole("button", {
      name: "Morning protocol",
    });
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(puts()).toEqual([
      ["/api/v1/checkin/2026-12-21", { morningProtocolDone: true }],
    ]);
  });

  it("counts deep work blocks up and down, never below zero", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    const group = await screen.findByRole("group", {
      name: "Deep work blocks",
    });
    await userEvent.click(
      within(group).getByRole("button", { name: "One less" }),
    );
    expect(within(group).getByText("0")).toBeInTheDocument();
    await userEvent.click(
      within(group).getByRole("button", { name: "One more" }),
    );
    await userEvent.click(
      within(group).getByRole("button", { name: "One more" }),
    );
    expect(within(group).getByText("2")).toBeInTheDocument();
    expect(puts().at(-1)).toEqual([
      "/api/v1/checkin/2026-12-21",
      { deepWorkBlocks: 2 },
    ]);
  });

  it("saves body weight when leaving the field", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    const input = await screen.findByLabelText("Body weight (kg)");
    await userEvent.type(input, "70.45");
    await userEvent.tab();
    expect(puts()).toEqual([
      ["/api/v1/checkin/2026-12-21", { bodyweightKg: 70.5 }],
    ]);
  });

  it("refuses an impossible body weight and says why", async () => {
    serverWith(view);
    render(<CheckInStrip />);
    const input = await screen.findByLabelText("Body weight (kg)");
    await userEvent.type(input, "7{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a weight between 20 and 300 kg.",
    );
    expect(puts()).toEqual([]);
  });

  it("keeps a tap on the device when offline and sends it when back online", async () => {
    serverWith(view, () => Promise.reject(new TypeError("offline")));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<CheckInStrip />);
    await userEvent.click(await screen.findByRole("radio", { name: "4" }));
    expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
    expect(pendingPatches()).toEqual({ "2026-12-21": { feel: 4 } });

    serverWith(view);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await Promise.resolve();
    });
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(pendingPatches()).toEqual({});
  });

  it("still works offline when today's check-in can't be loaded", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<CheckInStrip />);
    await userEvent.click(await screen.findByRole("radio", { name: "5" }));
    expect(await screen.findByText(/Saved on this device/)).toBeInTheDocument();
    expect(Object.values(pendingPatches())).toEqual([{ feel: 5 }]);
  });
});
