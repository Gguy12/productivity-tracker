// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkSession, WorkView } from "../../core/work";
import { formatClock, ProductivityScreen } from "./ProductivityScreen";

const WEEK = "2026-12-20";
const PLAN = { deepGoal: "Thesis draft", deepSessions: [{ id: "d1", title: "Chapter 2" }], shallowTasks: [{ id: "s1", title: "Clean the room", durationMin: 15 as const }] };

function session(changes: Partial<WorkSession>): WorkSession {
  return {
    id: 7,
    kind: "deep",
    weekStart: WEEK,
    itemId: "d1",
    title: "Chapter 2",
    plannedSec: 10800,
    startedAtUtc: "2026-12-21T08:00:00.000Z",
    endedAtUtc: null,
    review: null,
    ...changes,
  };
}

type Call = { url: string; method: string; body: unknown };

/** Answers GET /api/v1/work with `view` and records every other request. */
function serve(view: WorkView | "fail") {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>((input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      const method = init?.method ?? "GET";
      if (method === "GET") {
        return Promise.resolve(view === "fail" ? new Response("{}", { status: 500 }) : new Response(JSON.stringify(view)));
      }
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : null });
      if (method === "POST" && url === "/api/v1/work/sessions") return Promise.resolve(new Response(JSON.stringify(session({})), { status: 201 }));
      if (url.endsWith("/finish")) return Promise.resolve(new Response(JSON.stringify(session({ endedAtUtc: "2026-12-21T09:00:00.000Z" }))));
      return Promise.resolve(new Response(null, { status: method === "DELETE" ? 204 : 200 }));
    }),
  );
  return calls;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("formatClock", () => {
  it("shows hours only when there are any", () => {
    expect(formatClock(10800)).toBe("3:00:00");
    expect(formatClock(25 * 60)).toBe("25:00");
    expect(formatClock(0)).toBe("0:00");
  });
});

describe("ProductivityScreen", () => {
  it("says it is loading", () => {
    serve({ weekStart: WEEK, plan: PLAN, sessions: [] });
    render(<ProductivityScreen />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading work");
  });

  it("offers a retry when loading fails", async () => {
    serve("fail");
    render(<ProductivityScreen />);
    expect(await screen.findByRole("button", { name: /Try again/ })).toBeInTheDocument();
  });

  it("points to Kickoff when nothing is planned", async () => {
    serve({ weekStart: WEEK, plan: null, sessions: [] });
    render(<ProductivityScreen />);
    expect(await screen.findByRole("link", { name: "Plan in Kickoff" })).toHaveAttribute("href", "#kickoff");
  });

  it("lists the planned sessions and tasks with their lengths and the week's numbers", async () => {
    serve({ weekStart: WEEK, plan: PLAN, sessions: [] });
    render(<ProductivityScreen />);
    const deep = await screen.findByRole("region", { name: /Deep work · Sessions/ });
    expect(deep).toHaveTextContent("Chapter 2");
    expect(deep).toHaveTextContent("3 h");
    expect(screen.getByRole("region", { name: /Shallow work · Tasks/ })).toHaveTextContent("15 min");
    const week = screen.getByRole("region", { name: /Deep work · This week/ });
    expect(week).toHaveTextContent("Goal: Thesis draft");
    expect(week).toHaveTextContent("0/1");
    expect(week).toHaveTextContent("no reviews");
  });

  it("starts the 3-hour timer for a planned session", async () => {
    const calls = serve({ weekStart: WEEK, plan: PLAN, sessions: [] });
    render(<ProductivityScreen />);
    await userEvent.click(await screen.findByRole("button", { name: "Start Chapter 2" }));
    expect(calls[0]).toEqual({ url: "/api/v1/work/sessions", method: "POST", body: { weekStart: WEEK, kind: "deep", itemId: "d1" } });
  });

  it("counts down a running timer and blocks starting another", async () => {
    serve({ weekStart: WEEK, plan: PLAN, sessions: [session({})] });
    render(<ProductivityScreen />);
    expect(await screen.findByRole("timer", { name: "Time left" })).toHaveTextContent("2:00:00");
    expect(screen.getByRole("button", { name: "Start Clean the room" })).toBeDisabled();
  });

  it("finishes a timer early", async () => {
    const calls = serve({ weekStart: WEEK, plan: PLAN, sessions: [session({})] });
    render(<ProductivityScreen />);
    await userEvent.click(await screen.findByRole("button", { name: "Finish early" }));
    expect(calls[0]).toMatchObject({ url: "/api/v1/work/sessions/7/finish", method: "POST" });
  });

  it("says time is up when the timer ran out with the app closed", async () => {
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    serve({ weekStart: WEEK, plan: PLAN, sessions: [session({})] });
    render(<ProductivityScreen />);
    expect(await screen.findByRole("timer")).toHaveTextContent("0:00");
    expect(screen.getByRole("button", { name: "Finish" })).toBeInTheDocument();
  });

  it("asks the deep work review after a session and saves it once every answer is in", async () => {
    const calls = serve({ weekStart: WEEK, plan: PLAN, sessions: [session({ endedAtUtc: "2026-12-21T11:00:00.000Z" })] });
    render(<ProductivityScreen />);
    const review = await screen.findByRole("region", { name: /Review · Chapter 2/ });
    const save = within(review).getByRole("button", { name: "Save review" });
    expect(save).toBeDisabled();

    await userEvent.click(within(review).getByRole("button", { name: "Some" }));
    await userEvent.click(within(within(review).getByRole("radiogroup", { name: /How deep was your focus/ })).getByRole("radio", { name: "4" }));
    await userEvent.click(within(review).getByRole("button", { name: "One more" }));
    await userEvent.click(within(within(review).getByRole("group", { name: "Phone out of reach?" })).getByRole("button", { name: "Yes" }));
    await userEvent.click(within(review).getByRole("button", { name: "About right" }));
    await userEvent.click(within(within(review).getByRole("radiogroup", { name: /Energy left/ })).getByRole("radio", { name: "3" }));
    await userEvent.type(within(review).getByLabelText(/Next step/), "Fix figure 3");
    await userEvent.click(save);

    expect(calls.at(-1)).toEqual({
      url: "/api/v1/work/sessions/7/review",
      method: "PUT",
      body: { kind: "deep", focusScore: 4, output: "some", distractions: 1, phoneAway: true, challenge: "right", energyScore: 3, nextStep: "Fix figure 3" },
    });
  });

  it("asks only what got done after a shallow task", async () => {
    const shallow = session({ kind: "shallow", itemId: "s1", title: "Clean the room", plannedSec: 900, endedAtUtc: "2026-12-21T08:15:00.000Z" });
    const calls = serve({ weekStart: WEEK, plan: PLAN, sessions: [shallow] });
    render(<ProductivityScreen />);
    const review = await screen.findByRole("region", { name: /Review · Clean the room/ });
    expect(within(review).queryByRole("radiogroup")).toBeNull();
    await userEvent.click(within(review).getByRole("button", { name: "All of it" }));
    await userEvent.click(within(review).getByRole("button", { name: "Save review" }));
    expect(calls.at(-1)?.body).toEqual({ kind: "shallow", output: "all", note: "" });
  });
});
