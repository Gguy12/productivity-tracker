import { describe, expect, it } from "vitest";
import { calendarWeekSchema } from "../core/calendar-view";
import { seal } from "./auth/token-box";
import { saveCalendarLink } from "./db/calendar-link";
import { fakeIdToken, ownerClaims, TEST_CLIENT_ID } from "./google/fake-google";
import { SESSION_SECRET, testApp } from "./testing/test-app";

// Monday 2026-12-21, 08:00 UTC; the owner's zone is UTC in tests.
const now = new Date("2026-12-21T08:00:00Z");
const nowSec = now.getTime() / 1000;

type Call = { url: string; method: string; body: string };

/** Stands in for Google's token, events, insert and revoke endpoints, and records every call. */
function fakeGoogle(
  options: {
    tokenStatus?: number;
    events?: unknown[];
    insertStatus?: number;
    idClaims?: object;
  } = {},
) {
  const calls: Call[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const fetcher: typeof fetch = (input, init) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, method: init?.method ?? "GET", body });
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      if (body.includes("grant_type=authorization_code")) {
        return Promise.resolve(
          json({
            id_token: fakeIdToken(options.idClaims ?? ownerClaims(nowSec)),
            refresh_token: "refresh-123",
          }),
        );
      }
      return Promise.resolve(
        json({ access_token: "access-123" }, options.tokenStatus ?? 200),
      );
    }
    if (url.startsWith("https://oauth2.googleapis.com/revoke"))
      return Promise.resolve(json({}));
    if (url.includes("/events?"))
      return Promise.resolve(json({ items: options.events ?? [] }));
    if (url.endsWith("/events"))
      return Promise.resolve(
        json(
          { id: "evt-1", htmlLink: "https://calendar.google.com/event?eid=1" },
          options.insertStatus ?? 200,
        ),
      );
    return Promise.resolve(json({ error: "unexpected" }, 404));
  };
  return { fetcher, calls };
}

async function linkedApp(google = fakeGoogle()) {
  const app = testApp(now, {}, google.fetcher);
  await saveCalendarLink(
    app.env.DB,
    await seal(SESSION_SECRET, "refresh-123"),
    now,
  );
  return { app, calls: google.calls };
}

async function week(app: ReturnType<typeof testApp>) {
  return calendarWeekSchema.parse(
    await (await app.get("/api/v1/calendar/week")).json(),
  );
}

const meeting = {
  summary: "Team meeting",
  start: { dateTime: "2026-12-21T08:00:00Z" },
  end: { dateTime: "2026-12-21T17:00:00Z" },
};

describe("GET /api/v1/calendar/week", () => {
  it("says when no calendar is connected", async () => {
    expect(await week(testApp(now))).toEqual({ status: "not-connected" });
  });

  it("suggests workouts around the owner's events", async () => {
    const { app } = await linkedApp(
      fakeGoogle({
        events: [
          meeting,
          {
            summary: "Holiday",
            start: { date: "2026-12-21" },
            end: { date: "2026-12-22" },
          },
        ],
      }),
    );
    const result = await week(app);
    if (result.status !== "connected")
      throw new Error(`Expected connected, got ${result.status}`);
    expect(result.events).toEqual([
      {
        title: "Team meeting",
        startUtc: "2026-12-21T08:00:00.000Z",
        endUtc: "2026-12-21T17:00:00.000Z",
      },
    ]);
    expect(result.suggestions[0]).toMatchObject({
      kind: "lift",
      startUtc: "2026-12-21T17:30:00.000Z",
    });
    expect(result.targetsFromPlan).toBe(false);
  });

  it("says the link expired when Google refuses the refresh token", async () => {
    const { app } = await linkedApp(fakeGoogle({ tokenStatus: 400 }));
    expect(await week(app)).toEqual({ status: "expired" });
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/calendar/week")).status).toBe(
      401,
    );
  });
});

describe("POST /api/v1/calendar/events", () => {
  const event = {
    title: "Lift",
    startUtc: "2026-12-22T07:00:00.000Z",
    endUtc: "2026-12-22T08:15:00.000Z",
    confirmed: true,
  };

  it("adds exactly the confirmed event to the main calendar", async () => {
    const { app, calls } = await linkedApp();
    const response = await app.post(
      "/api/v1/calendar/events",
      JSON.stringify(event),
      "application/json",
    );
    expect(response.status).toBe(201);
    const insert = calls.find(
      (call) =>
        call.method === "POST" &&
        call.url.endsWith("/calendars/primary/events"),
    );
    expect(JSON.parse(insert?.body ?? "{}")).toMatchObject({
      summary: "Lift",
      start: { dateTime: event.startUtc },
      end: { dateTime: event.endUtc },
    });
  });

  it("adds nothing without confirmation, in the past, or over 3 hours", async () => {
    const { app, calls } = await linkedApp();
    const unconfirmed = { ...event, confirmed: undefined };
    for (const body of [
      unconfirmed,
      { ...event, startUtc: "2026-12-20T07:00:00.000Z" },
      { ...event, endUtc: "2026-12-22T11:00:00.000Z" },
    ]) {
      expect(
        (
          await app.post(
            "/api/v1/calendar/events",
            JSON.stringify(body),
            "application/json",
          )
        ).status,
      ).toBe(400);
    }
    expect(calls.some((call) => call.url.endsWith("/events"))).toBe(false);
  });

  it("refuses while no calendar is connected", async () => {
    expect(
      (
        await testApp(now).post(
          "/api/v1/calendar/events",
          JSON.stringify(event),
          "application/json",
        )
      ).status,
    ).toBe(409);
  });

  it("reports a refused insert", async () => {
    const { app } = await linkedApp(fakeGoogle({ insertStatus: 403 }));
    expect(
      (
        await app.post(
          "/api/v1/calendar/events",
          JSON.stringify(event),
          "application/json",
        )
      ).status,
    ).toBe(502);
  });
});

describe("linking and unlinking", () => {
  async function startLink(app: ReturnType<typeof testApp>) {
    const start = await app.get("/api/v1/auth/google/calendar");
    const location = new URL(start.headers.get("Location") ?? "");
    const cookie = (start.headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";
    return {
      location,
      cookie,
      state: location.searchParams.get("state") ?? "",
    };
  }

  it("asks Google for offline access to the owner's own calendars", async () => {
    const { location } = await startLink(testApp(now));
    expect(location.searchParams.get("scope")).toContain(
      "calendar.events.owned",
    );
    expect(location.searchParams.get("access_type")).toBe("offline");
  });

  it("stores the link sealed after the owner agrees, and never exports it", async () => {
    const google = fakeGoogle();
    const app = testApp(
      now,
      { GOOGLE_CLIENT_ID: TEST_CLIENT_ID },
      google.fetcher,
    );
    const { cookie, state } = await startLink(app);
    const callback = await app.anonymous(
      `/api/v1/auth/google/calendar/callback?code=abc&state=${state}`,
      { headers: { Cookie: cookie } },
    );
    expect(callback.headers.get("Location")).toBe("/#start");
    expect((await week(app)).status).toBe("connected");
    const exported = await (await app.get("/api/v1/export")).text();
    expect(exported).not.toContain("refresh-123");
    expect(exported).not.toContain("calendar_link");
  });

  it("refuses a callback with the wrong state or another Google account", async () => {
    const stranger = fakeGoogle({
      idClaims: { ...ownerClaims(nowSec), email: "someone@example.com" },
    });
    const app = testApp(
      now,
      { GOOGLE_CLIENT_ID: TEST_CLIENT_ID },
      stranger.fetcher,
    );
    const { cookie, state } = await startLink(app);
    const wrongState = await app.anonymous(
      `/api/v1/auth/google/calendar/callback?code=abc&state=nope`,
      { headers: { Cookie: cookie } },
    );
    expect(wrongState.headers.get("Location")).toBe("/?calendar=failed#start");
    const { cookie: cookie2, state: state2 } = await startLink(app);
    const wrongAccount = await app.anonymous(
      `/api/v1/auth/google/calendar/callback?code=abc&state=${state2}`,
      { headers: { Cookie: cookie2 } },
    );
    expect(wrongAccount.headers.get("Location")).toBe(
      "/?calendar=failed#start",
    );
    expect(state).not.toBe(state2);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });

  it("disconnecting revokes access at Google and forgets the link", async () => {
    const { app, calls } = await linkedApp();
    expect((await app.delete("/api/v1/calendar/link")).status).toBe(204);
    expect(
      calls.some((call) =>
        call.url.startsWith("https://oauth2.googleapis.com/revoke"),
      ),
    ).toBe(true);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });

  it("deleting all data also unlinks the calendar", async () => {
    const { app, calls } = await linkedApp();
    expect(
      (await app.delete("/api/v1/data", { confirm: "DELETE" })).status,
    ).toBe(204);
    expect(
      calls.some((call) =>
        call.url.startsWith("https://oauth2.googleapis.com/revoke"),
      ),
    ).toBe(true);
    expect(await week(app)).toEqual({ status: "not-connected" });
  });
});
