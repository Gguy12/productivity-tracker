import { describe, expect, it } from "vitest";
import { z } from "zod";
import { calendarWeekSchema } from "../core/calendar-view";
import { DEFAULT_SCHEDULE } from "../core/schedule";
import { weekBoardViewSchema } from "../core/week-board";
import { saveSchedule } from "./db/lifttrack";
import { seal } from "./auth/token-box";
import { saveCalendarLink } from "./db/calendar-link";
import { fakeIdToken, ownerClaims, TEST_CLIENT_ID } from "./google/fake-google";
import { SESSION_SECRET, testApp } from "./testing/test-app";

// Monday 2026-12-21, 08:00 UTC; the owner's zone is UTC in tests.
const now = new Date("2026-12-21T08:00:00Z");
const nowSec = now.getTime() / 1000;

type Call = { url: string; method: string; body: string };

// What Google's Calendar API needs in a request (its v3 reference). Anything else gets a 400, as Google would answer.
const instant = z.iso.datetime({ offset: true });
const listQuery = z
  .object({ timeMin: instant, timeMax: instant, singleEvents: z.enum(["true", "false"]), orderBy: z.enum(["startTime", "updated"]), maxResults: z.coerce.number().int().min(1).max(2500) })
  .refine((q) => Date.parse(q.timeMin) < Date.parse(q.timeMax), "timeMax must be after timeMin")
  .refine((q) => q.orderBy !== "startTime" || q.singleEvents === "true", "startTime order needs single events");
const newEvent = z
  .object({ summary: z.string(), start: z.object({ dateTime: instant }), end: z.object({ dateTime: instant }) })
  .refine((e) => Date.parse(e.start.dateTime) < Date.parse(e.end.dateTime), "the event must end after it starts");

/** Stands in for Google's token, events, insert and revoke endpoints, and records every call. */
function fakeGoogle(options: { tokenStatus?: number; events?: unknown[]; insertStatus?: number; idClaims?: object; stored?: Record<string, unknown> } = {}) {
  const calls: Call[] = [];
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const fetcher: typeof fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method: init?.method ?? "GET", body });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      if (body.includes("grant_type=authorization_code")) {
        return Promise.resolve(json({ id_token: fakeIdToken(options.idClaims ?? ownerClaims(nowSec)), refresh_token: "refresh-123" }));
      }
      return Promise.resolve(json({ access_token: "access-123" }, options.tokenStatus ?? 200));
    }
    if (url.startsWith("https://oauth2.googleapis.com/revoke")) return Promise.resolve(json({}));
    if (new Headers(init?.headers).get("Authorization") !== "Bearer access-123") return Promise.resolve(json({ error: "unauthorized" }, 401));
    if (url.includes("/events?") && !listQuery.safeParse(Object.fromEntries(new URL(url).searchParams)).success) return Promise.resolve(json({ error: "bad request" }, 400));
    if (url.includes("/events?")) return Promise.resolve(json({ items: options.events ?? [] }));
    const one = /\/events\/([^/?]+)$/.exec(url)?.[1];
    if (one !== undefined) {
      const stored = options.stored?.[decodeURIComponent(one)];
      if (stored === undefined) return Promise.resolve(json({ error: "not found" }, 404));
      return Promise.resolve(init?.method === "DELETE" ? new Response(null, { status: 204 }) : json(stored));
    }
    if (url.endsWith("/events") && !newEvent.safeParse(JSON.parse(body)).success) return Promise.resolve(json({ error: "bad request" }, 400));
    if (url.endsWith("/events")) return Promise.resolve(json({ id: "evt-1", htmlLink: "https://calendar.google.com/event?eid=1" }, options.insertStatus ?? 200));
    return Promise.resolve(json({ error: "unexpected" }, 404));
  };
  return { fetcher, calls };
}

async function linkedApp(google = fakeGoogle()) {
  const app = testApp(now, {}, google.fetcher);
  await saveCalendarLink(app.env.DB, await seal(SESSION_SECRET, "refresh-123"), now);
  return { app, calls: google.calls };
}

async function week(app: ReturnType<typeof testApp>) {
  return calendarWeekSchema.parse(await (await app.get("/api/v1/calendar/week")).json());
}

const meeting = { summary: "Team meeting", start: { dateTime: "2026-12-21T08:00:00Z" }, end: { dateTime: "2026-12-21T17:00:00Z" } };

describe("GET /api/v1/calendar/week", () => {
  it("says when no calendar is connected", async () => {
    expect(await week(testApp(now))).toEqual({ status: "not-connected" });
  });

  it("suggests workouts around the owner's events", async () => {
    const { app } = await linkedApp(fakeGoogle({ events: [meeting, { summary: "Holiday", start: { date: "2026-12-21" }, end: { date: "2026-12-22" } }] }));
    const result = await week(app);
    if (result.status !== "connected") throw new Error(`Expected connected, got ${result.status}`);
    expect(result.events).toEqual([{ title: "Team meeting", startUtc: "2026-12-21T08:00:00.000Z", endUtc: "2026-12-21T17:00:00.000Z" }]);
    expect(result.suggestions[0]).toMatchObject({ kind: "lift", startUtc: "2026-12-21T17:30:00.000Z" });
    expect(result.targetsFromPlan).toBe(false);
  });

  it("says the link expired when Google refuses the refresh token", async () => {
    const { app } = await linkedApp(fakeGoogle({ tokenStatus: 400 }));
    expect(await week(app)).toEqual({ status: "expired" });
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/calendar/week")).status).toBe(401);
  });
});

describe("POST /api/v1/calendar/events", () => {
  const event = { title: "Lift", startUtc: "2026-12-22T07:00:00.000Z", endUtc: "2026-12-22T08:15:00.000Z", confirmed: true };

  it("adds exactly the confirmed event to the main calendar", async () => {
    const { app, calls } = await linkedApp();
    const response = await app.post("/api/v1/calendar/events", JSON.stringify(event), "application/json");
    expect(response.status).toBe(201);
    const insert = calls.find((call) => call.method === "POST" && call.url.endsWith("/calendars/primary/events"));
    expect(JSON.parse(insert?.body ?? "{}")).toMatchObject({ summary: "Lift", start: { dateTime: event.startUtc }, end: { dateTime: event.endUtc } });
  });

  it("adds nothing without confirmation, in the past, or over 3 hours", async () => {
    const { app, calls } = await linkedApp();
    const unconfirmed = { ...event, confirmed: undefined };
    for (const body of [unconfirmed, { ...event, startUtc: "2026-12-20T07:00:00.000Z" }, { ...event, endUtc: "2026-12-22T11:00:00.000Z" }]) {
      expect((await app.post("/api/v1/calendar/events", JSON.stringify(body), "application/json")).status).toBe(400);
    }
    expect(calls.some((call) => call.url.endsWith("/events"))).toBe(false);
  });

  it("refuses while no calendar is connected", async () => {
    expect((await testApp(now).post("/api/v1/calendar/events", JSON.stringify(event), "application/json")).status).toBe(409);
  });

  it("reports a refused insert", async () => {
    const { app } = await linkedApp(fakeGoogle({ insertStatus: 403 }));
    expect((await app.post("/api/v1/calendar/events", JSON.stringify(event), "application/json")).status).toBe(502);
  });
});

describe("linking and unlinking", () => {
  async function startLink(app: ReturnType<typeof testApp>) {
    const start = await app.get("/api/v1/auth/google/calendar");
    const location = new URL(start.headers.get("Location") ?? "");
    const cookie = (start.headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";
    return { location, cookie, state: location.searchParams.get("state") ?? "" };
  }

  it("asks Google for offline access to the owner's own calendars", async () => {
    const { location } = await startLink(testApp(now));
    expect(location.searchParams.get("scope")).toContain("calendar.events.owned");
    expect(location.searchParams.get("access_type")).toBe("offline");
  });

  it("stores the link sealed after the owner agrees, and never exports it", async () => {
    const google = fakeGoogle();
    const app = testApp(now, { GOOGLE_CLIENT_ID: TEST_CLIENT_ID }, google.fetcher);
    const { cookie, state } = await startLink(app);
    const callback = await app.anonymous(`/api/v1/auth/google/calendar/callback?code=abc&state=${state}`, { headers: { Cookie: cookie } });
    expect(callback.headers.get("Location")).toBe("/#kickoff");
    expect((await week(app)).status).toBe("connected");
    const exported = await (await app.get("/api/v1/export")).text();
    expect(exported).not.toContain("refresh-123");
    expect(exported).not.toContain("calendar_link");
  });

  it("refuses a callback with the wrong state or another Google account", async () => {
    const stranger = fakeGoogle({ idClaims: { ...ownerClaims(nowSec), email: "someone@example.com" } });
    const app = testApp(now, { GOOGLE_CLIENT_ID: TEST_CLIENT_ID }, stranger.fetcher);
    const { cookie, state } = await startLink(app);
    const wrongState = await app.anonymous(`/api/v1/auth/google/calendar/callback?code=abc&state=nope`, { headers: { Cookie: cookie } });
    expect(wrongState.headers.get("Location")).toBe("/?calendar=failed#kickoff");
    const { cookie: cookie2, state: state2 } = await startLink(app);
    const wrongAccount = await app.anonymous(`/api/v1/auth/google/calendar/callback?code=abc&state=${state2}`, { headers: { Cookie: cookie2 } });
    expect(wrongAccount.headers.get("Location")).toBe("/?calendar=failed#kickoff");
    expect(state).not.toBe(state2);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });

  it("disconnecting revokes access at Google and forgets the link", async () => {
    const { app, calls } = await linkedApp();
    expect((await app.delete("/api/v1/calendar/link")).status).toBe(204);
    expect(calls.some((call) => call.url.startsWith("https://oauth2.googleapis.com/revoke"))).toBe(true);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });

  it("deleting all data also unlinks the calendar", async () => {
    const { app, calls } = await linkedApp();
    expect((await app.delete("/api/v1/data", { confirm: "DELETE" })).status).toBe(204);
    expect(calls.some((call) => call.url.startsWith("https://oauth2.googleapis.com/revoke"))).toBe(true);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });
});

describe("GET /api/v1/week/board", () => {
  const board = async (app: ReturnType<typeof testApp>, query = "") => weekBoardViewSchema.parse(await (await app.get(`/api/v1/week/board${query}`)).json());
  const appEvent = { id: "app-1", summary: "Legs", start: { dateTime: "2026-12-24T07:00:00Z" }, end: { dateTime: "2026-12-24T08:15:00Z" }, extendedProperties: { private: { app: "productivity-tracker" } } };

  it("gives this week's 7 days with the plan, even without a calendar", async () => {
    const app = testApp(now);
    await saveSchedule(app.env.DB, "2026-12-20", [{ date: "2026-12-22", workoutName: "Legs" }]);
    const view = await board(app);
    expect(view).toMatchObject({ weekStart: "2026-12-20", today: "2026-12-21", calendar: "not-connected" });
    expect(view.days).toHaveLength(7);
    expect(view.days[2]).toMatchObject({ date: "2026-12-22", planned: [{ workoutName: "Legs", status: "planned" }], slots: [] });
  });

  it("adds the calendar's events and a free time for each planned workout not in it", async () => {
    const { app } = await linkedApp(fakeGoogle({ events: [meeting, appEvent] }));
    await saveSchedule(app.env.DB, "2026-12-20", [{ date: "2026-12-22", workoutName: "Legs" }, { date: "2026-12-24", workoutName: "Legs" }]);
    const view = await board(app);
    expect(view.calendar).toBe("connected");
    expect(view.days[1]?.events.map((e) => e.title)).toEqual(["Team meeting"]);
    expect(view.days[2]?.slots).toEqual([expect.objectContaining({ title: "Legs", date: "2026-12-22", startUtc: "2026-12-22T06:00:00.000Z" })]);
    expect(view.days[4]).toMatchObject({ events: [{ id: "app-1", fromApp: true }], slots: [] });
  });

  it("opens next week, and refuses a day that doesn't start a week", async () => {
    const app = testApp(now);
    expect((await board(app, "?week=2026-12-27")).weekStart).toBe("2026-12-27");
    expect((await app.get("/api/v1/week/board?week=2026-12-28")).status).toBe(400);
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/week/board")).status).toBe(401);
  });
});

describe("DELETE /api/v1/calendar/events/:id", () => {
  const ours = { id: "app-1", summary: "Legs", start: { dateTime: "2026-12-24T07:00:00Z" }, end: { dateTime: "2026-12-24T08:15:00Z" }, extendedProperties: { private: { app: "productivity-tracker" } } };
  const theirs = { id: "mine", summary: "Dentist", start: { dateTime: "2026-12-24T07:00:00Z" }, end: { dateTime: "2026-12-24T08:00:00Z" } };
  const remove = (app: ReturnType<typeof testApp>, id: string, body: unknown = { confirmed: true }) => app.delete(`/api/v1/calendar/events/${id}`, body);

  it("removes an event the app added, once confirmed", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ stored: { "app-1": ours } }));
    expect((await remove(app, "app-1")).status).toBe(204);
    expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/events/app-1"))).toBe(true);
  });

  it("never removes an event the owner made", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ stored: { mine: theirs } }));
    expect((await remove(app, "mine")).status).toBe(403);
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("removes nothing without confirmation", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ stored: { "app-1": ours } }));
    expect((await remove(app, "app-1", {})).status).toBe(400);
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
  });

  it("says when the event is gone already", async () => {
    const { app } = await linkedApp(fakeGoogle({ stored: {} }));
    expect((await remove(app, "app-1")).status).toBe(404);
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/calendar/events/app-1", { method: "DELETE" })).status).toBe(401);
  });
});

describe("adding LiftTrack workouts to the calendar automatically", () => {
  const ours = { id: "evt-1", summary: "Push", start: { dateTime: "2026-12-22T06:00:00Z" }, end: { dateTime: "2026-12-22T07:15:00Z" }, extendedProperties: { private: { app: "productivity-tracker" } } };
  const turnOn = (app: ReturnType<typeof testApp>) => app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, calendarAutoAdd: true });
  const sync = async (app: ReturnType<typeof testApp>) => (await app.postJson("/api/v1/calendar/auto-sync", {})).json();
  const inserts = (calls: Call[]) => calls.filter((call) => call.method === "POST" && call.url.endsWith("/events"));

  it("adds nothing until the owner turns it on", async () => {
    const { app, calls } = await linkedApp();
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-22", workoutName: "Push" }]);
    expect(await sync(app)).toEqual({ status: "off" });
    expect(inserts(calls)).toEqual([]);
  });

  it("adds each scheduled workout once, at a free time that day, saying where it came from", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ events: [meeting] }));
    await turnOn(app);
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-21", workoutName: "Push" }, { date: "2026-12-23", workoutName: "Easy run" }]);
    expect(await sync(app)).toEqual({ status: "done", added: 2, moved: 0, removed: 0, noRoom: 0 });
    const [today, run] = inserts(calls).map((call) => JSON.parse(call.body) as { summary: string; description: string; start: { dateTime: string }; end: { dateTime: string } });
    // Today's meeting runs 08:00 to 17:00, so Push goes after it and its 15-minute buffer.
    expect(today).toMatchObject({ summary: "Push", start: { dateTime: "2026-12-21T17:30:00.000Z" } });
    expect(run).toMatchObject({ summary: "Easy run", start: { dateTime: "2026-12-23T06:00:00.000Z" }, end: { dateTime: "2026-12-23T06:45:00.000Z" } });
    expect(today?.description).toMatch(/LiftTrack/);
    expect(await sync(app)).toEqual({ status: "done", added: 0, moved: 0, removed: 0, noRoom: 0 });
  });

  it("removes the app's event when LiftTrack drops the workout", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ stored: { "evt-1": ours } }));
    await turnOn(app);
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-22", workoutName: "Push" }]);
    await sync(app);
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-24", workoutName: "Push" }]);
    expect(await sync(app)).toEqual({ status: "done", added: 1, moved: 0, removed: 1, noRoom: 0 });
    expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/events/evt-1"))).toBe(true);
  });

  it("uses the owner's usual time and moves the event when that time changes", async () => {
    const { app, calls } = await linkedApp(fakeGoogle({ events: [meeting], stored: { "evt-1": ours } }));
    await app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, calendarAutoAdd: true, workoutTimes: { Push: 9 * 60 } });
    await saveSchedule(app.env.DB, "2026-12-21", [{ date: "2026-12-22", workoutName: "Push" }]);
    await sync(app);
    expect(JSON.parse(inserts(calls)[0]?.body ?? "{}")).toMatchObject({ start: { dateTime: "2026-12-22T09:00:00.000Z" } });

    await app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, calendarAutoAdd: true, workoutTimes: { Push: 18 * 60 } });
    expect(await sync(app)).toEqual({ status: "done", added: 0, moved: 1, removed: 0, noRoom: 0 });
    expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/events/evt-1"))).toBe(true);
    expect(JSON.parse(inserts(calls)[1]?.body ?? "{}")).toMatchObject({ start: { dateTime: "2026-12-22T18:00:00.000Z" } });
    expect(await sync(app)).toEqual({ status: "done", added: 0, moved: 0, removed: 0, noRoom: 0 });
  });

  it("says when the calendar isn't connected", async () => {
    const app = testApp(now);
    await turnOn(app);
    expect(await sync(app)).toEqual({ status: "not-connected" });
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/calendar/auto-sync", { method: "POST" })).status).toBe(401);
  });
});
