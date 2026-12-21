import { describe, expect, it } from "vitest";
import { todayViewSchema } from "../core/today";
import { createApp, type Bindings } from "./app";
import { createSessionToken } from "./auth/session";
import {
  fakeIdToken,
  fakeTokenEndpoint,
  ownerClaims,
  TEST_CLIENT_ID,
} from "./google/fake-google";
import { createTestDatabase } from "./testing/test-database";

const fixedNow = new Date("2026-12-21T09:00:00Z"); // a Monday
const nowSec = fixedNow.getTime() / 1000;
const SESSION_SECRET = "test-session-secret-at-least-32-chars";
const googleAnswersOwner = fakeTokenEndpoint({
  id_token: fakeIdToken(ownerClaims(nowSec)),
});
const app = createApp({ now: () => fixedNow, fetch: googleAnswersOwner });

function liveEnv(overrides: Partial<Bindings> = {}): Bindings {
  return {
    DEMO_MODE: "false",
    OWNER_TIME_ZONE: "UTC",
    DB: createTestDatabase(),
    OWNER_EMAIL: "Owner@Example.com",
    GOOGLE_CLIENT_ID: TEST_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: "test-client-secret",
    SESSION_SECRET,
    ...overrides,
  };
}
const demoEnv = (): Bindings => liveEnv({ DEMO_MODE: "true" });

async function signedInHeaders(): Promise<Record<string, string>> {
  return {
    Cookie: `session=${await createSessionToken(SESSION_SECRET, nowSec + 3600)}`,
  };
}

function cookieValue(response: Response, name: string): string | undefined {
  const header = response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith(`${name}=`));
  return header?.split(";")[0]?.slice(name.length + 1);
}

describe("GET /api/v1/health", () => {
  it("answers without login", async () => {
    const response = await app.request("/api/v1/health", {}, liveEnv());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("GET /api/v1/today", () => {
  it("returns today's demo view in demo mode", async () => {
    const response = await app.request("/api/v1/today", {}, demoEnv());
    expect(response.status).toBe(200);
    const view = todayViewSchema.parse(await response.json());
    expect(view.date).toBe("2026-12-21");
    expect(view.workout?.name).toBe("Upper body strength");
  });

  it("uses the owner's time zone to pick the day", async () => {
    const lateMonday = createApp({
      now: () => new Date("2026-12-21T23:30:00Z"),
      fetch: googleAnswersOwner,
    });
    const response = await lateMonday.request(
      "/api/v1/today",
      {},
      { ...demoEnv(), OWNER_TIME_ZONE: "Asia/Tokyo" },
    );
    const view = todayViewSchema.parse(await response.json());
    expect(view.date).toBe("2026-12-22");
  });

  it("requires login when demo mode is off", async () => {
    const response = await app.request("/api/v1/today", {}, liveEnv());
    expect(response.status).toBe(401);
  });

  it("works when signed in", async () => {
    const response = await app.request(
      "/api/v1/today",
      { headers: await signedInHeaders() },
      liveEnv(),
    );
    expect(response.status).toBe(200);
  });

  it("refuses to run with a bad time zone setting", async () => {
    const response = await app.request(
      "/api/v1/today",
      {},
      { ...demoEnv(), OWNER_TIME_ZONE: "Mars/Base" },
    );
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Server setting OWNER_TIME_ZONE is not a valid time zone",
    });
  });
});

describe("unknown API routes", () => {
  it("still require login when demo mode is off", async () => {
    const response = await app.request("/api/v1/nothing-here", {}, liveEnv());
    expect(response.status).toBe(401);
  });

  it("answer 404 when logged in or in demo mode", async () => {
    const response = await app.request("/api/v1/nothing-here", {}, demoEnv());
    expect(response.status).toBe(404);
  });
});

describe("sessions", () => {
  it("refuse an expired session", async () => {
    const expired = await createSessionToken(SESSION_SECRET, nowSec - 1);
    const response = await app.request(
      "/api/v1/me",
      { headers: { Cookie: `session=${expired}` } },
      liveEnv(),
    );
    expect(response.status).toBe(401);
  });

  it("refuse a session signed with another secret", async () => {
    const forged = await createSessionToken(
      "another-secret-that-is-long-enough-1",
      nowSec + 3600,
    );
    const response = await app.request(
      "/api/v1/me",
      { headers: { Cookie: `session=${forged}` } },
      liveEnv(),
    );
    expect(response.status).toBe(401);
  });

  it("GET /me says whether the app runs on demo data", async () => {
    const live = await app.request(
      "/api/v1/me",
      { headers: await signedInHeaders() },
      liveEnv(),
    );
    expect(await live.json()).toEqual({ demo: false });
    const demo = await app.request("/api/v1/me", {}, demoEnv());
    expect(await demo.json()).toEqual({ demo: true });
  });
});

describe("Google sign-in", () => {
  async function startSignIn(env: Bindings) {
    const response = await app.request("/api/v1/auth/google", {}, env);
    const location = new URL(response.headers.get("Location") ?? "");
    return {
      response,
      state: location.searchParams.get("state") ?? "",
      stateCookie: cookieValue(response, "oauth_state"),
    };
  }

  async function finishSignIn(
    env: Bindings,
    appUnderTest = app,
    stateOverride?: string,
  ) {
    const { state, stateCookie } = await startSignIn(env);
    return appUnderTest.request(
      `/api/v1/auth/google/callback?code=test-code&state=${stateOverride ?? state}`,
      { headers: { Cookie: `oauth_state=${stateCookie ?? ""}` } },
      env,
    );
  }

  it("sends the browser to Google with a one-time state", async () => {
    const { response, state, stateCookie } = await startSignIn(liveEnv());
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toMatch(
      /^https:\/\/accounts\.google\.com\//,
    );
    expect(state.length).toBeGreaterThan(20);
    expect(stateCookie).toBe(state);
  });

  it("signs the owner in and goes back to the app", async () => {
    const env = liveEnv();
    const response = await finishSignIn(env);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/");
    const session = cookieValue(response, "session") ?? "";
    const me = await app.request(
      "/api/v1/me",
      { headers: { Cookie: `session=${session}` } },
      env,
    );
    expect(me.status).toBe(200);
  });

  it("keeps the session cookie away from page scripts and other sites", async () => {
    const response = await finishSignIn(liveEnv());
    const header =
      response.headers
        .getSetCookie()
        .find((cookie) => cookie.startsWith("session=")) ?? "";
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/Secure/);
    expect(header).toMatch(/SameSite=Strict/);
  });

  it("refuses any Google account other than the owner's", async () => {
    const stranger = fakeTokenEndpoint({
      id_token: fakeIdToken({
        ...ownerClaims(nowSec),
        email: "someone@example.com",
      }),
    });
    const strangerApp = createApp({ now: () => fixedNow, fetch: stranger });
    const response = await finishSignIn(liveEnv(), strangerApp);
    expect(response.headers.get("Location")).toBe("/?signin=denied");
    expect(cookieValue(response, "session")).toBeUndefined();
  });

  it("refuses a callback whose state doesn't match, which blocks forged sign-ins", async () => {
    const response = await finishSignIn(liveEnv(), app, "forged-state");
    expect(response.headers.get("Location")).toBe("/?signin=failed");
    expect(cookieValue(response, "session")).toBeUndefined();
  });

  it("reports a failed sign-in when Google rejects the code", async () => {
    const rejecting = createApp({
      now: () => fixedNow,
      fetch: fakeTokenEndpoint({ error: "invalid_grant" }, 400),
    });
    const response = await finishSignIn(liveEnv(), rejecting);
    expect(response.headers.get("Location")).toBe("/?signin=failed");
  });

  it("explains when sign-in is not set up on the server", async () => {
    const response = await app.request(
      "/api/v1/auth/google",
      {},
      liveEnv({ GOOGLE_CLIENT_ID: undefined }),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error:
        "Sign-in is not set up: OWNER_EMAIL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET are needed",
    });
  });

  it("refuses a short session secret", async () => {
    const response = await app.request(
      "/api/v1/auth/google",
      {},
      liveEnv({ SESSION_SECRET: "short" }),
    );
    expect(response.status).toBe(503);
  });

  it("signing out clears the session", async () => {
    const response = await app.request(
      "/api/v1/auth/sign-out",
      { method: "POST" },
      liveEnv(),
    );
    expect(response.status).toBe(204);
    expect(cookieValue(response, "session")).toBe("");
  });
});

describe("export and delete", () => {
  function addDailyLog(env: Bindings) {
    return env.DB.prepare(
      "INSERT INTO daily_logs (date, subjective_feel, updated_at_utc) VALUES (?, ?, ?)",
    )
      .bind("2026-12-20", 4, "2026-12-20T07:00:00Z")
      .run();
  }

  it("exports every table as a JSON download", async () => {
    const env = liveEnv();
    await addDailyLog(env);
    const response = await app.request(
      "/api/v1/export",
      { headers: await signedInHeaders() },
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toBe(
      'attachment; filename="productivity-tracker-export-2026-12-21.json"',
    );
    const body = await response.json<{
      exportedAtUtc: string;
      tables: Record<string, unknown[]>;
    }>();
    expect(body.exportedAtUtc).toBe("2026-12-21T09:00:00.000Z");
    expect(Object.keys(body.tables).sort()).toEqual([
      "cardio_sessions",
      "daily_logs",
      "exercise_muscle_groups",
      "lift_sets",
      "muscle_targets",
      "sync_runs",
      "week_plans",
      "week_reviews",
    ]);
    expect(body.tables.daily_logs).toHaveLength(1);
  });

  it("exports empty tables when there is no data yet", async () => {
    const response = await app.request(
      "/api/v1/export",
      { headers: await signedInHeaders() },
      liveEnv(),
    );
    const body = await response.json<{ tables: Record<string, unknown[]> }>();
    expect(Object.values(body.tables).every((rows) => rows.length === 0)).toBe(
      true,
    );
  });

  it("deletes all data after the exact confirmation", async () => {
    const env = liveEnv();
    await addDailyLog(env);
    const response = await app.request(
      "/api/v1/data",
      {
        method: "DELETE",
        headers: {
          ...(await signedInHeaders()),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirm: "DELETE" }),
      },
      env,
    );
    expect(response.status).toBe(204);
    expect(await env.DB.prepare("SELECT * FROM daily_logs").all()).toEqual({
      results: [],
    });
  });

  it("keeps the data without the confirmation", async () => {
    const env = liveEnv();
    await addDailyLog(env);
    const response = await app.request(
      "/api/v1/data",
      {
        method: "DELETE",
        headers: {
          ...(await signedInHeaders()),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirm: "yes" }),
      },
      env,
    );
    expect(response.status).toBe(400);
    expect(
      (await env.DB.prepare("SELECT * FROM daily_logs").all()).results,
    ).toHaveLength(1);
  });

  it("require login", async () => {
    expect((await app.request("/api/v1/export", {}, liveEnv())).status).toBe(
      401,
    );
    expect(
      (await app.request("/api/v1/data", { method: "DELETE" }, liveEnv()))
        .status,
    ).toBe(401);
  });
});
