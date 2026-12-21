import { describe, expect, it } from "vitest";
import { checkInViewSchema } from "../core/checkin";
import { createApp, type Bindings } from "./app";
import { createSessionToken } from "./auth/session";
import { fakeTokenEndpoint } from "./google/fake-google";
import { createTestDatabase } from "./testing/test-database";

const fixedNow = new Date("2026-12-21T09:00:00Z");
const nowSec = fixedNow.getTime() / 1000;
const SESSION_SECRET = "test-session-secret-at-least-32-chars";
const app = createApp({ now: () => fixedNow, fetch: fakeTokenEndpoint({}) });

function liveEnv(overrides: Partial<Bindings> = {}): Bindings {
  return {
    DEMO_MODE: "false",
    OWNER_TIME_ZONE: "UTC",
    DB: createTestDatabase(),
    OWNER_EMAIL: "owner@example.com",
    GOOGLE_CLIENT_ID: "id",
    GOOGLE_CLIENT_SECRET: "secret",
    SESSION_SECRET,
    ...overrides,
  };
}

async function headers(): Promise<Record<string, string>> {
  return {
    Cookie: `session=${await createSessionToken(SESSION_SECRET, nowSec + 86_400)}`,
    "Content-Type": "application/json",
  };
}

async function getToday(env: Bindings) {
  const response = await app.request(
    "/api/v1/checkin/today",
    { headers: await headers() },
    env,
  );
  return {
    status: response.status,
    view: checkInViewSchema.parse(await response.json()),
  };
}

async function put(env: Bindings, date: string, body: unknown) {
  return app.request(
    `/api/v1/checkin/${date}`,
    { method: "PUT", headers: await headers(), body: JSON.stringify(body) },
    env,
  );
}

describe("GET /api/v1/checkin/today", () => {
  it("returns an empty check-in and missing recovery when nothing is stored", async () => {
    const { status, view } = await getToday(liveEnv());
    expect(status).toBe(200);
    expect(view.date).toBe("2026-12-21");
    expect(view.checkIn).toEqual({
      feel: null,
      morningProtocolDone: null,
      fuelTargetHit: null,
      deepWorkBlocks: null,
      bodyweightKg: null,
    });
    expect(view.recovery).toEqual({
      hrv7dMs: null,
      hrvBaselineMs: null,
      restingHrBpm: null,
      restingHrBaselineBpm: null,
    });
  });

  it("uses the owner's day, not the server's", async () => {
    const { view } = await getToday(
      liveEnv({ OWNER_TIME_ZONE: "Pacific/Kiritimati" }),
    );
    expect(view.date).toBe("2026-12-21");
    const late = createApp({
      now: () => new Date("2026-12-21T23:00:00Z"),
      fetch: fakeTokenEndpoint({}),
    });
    const response = await late.request(
      "/api/v1/checkin/today",
      { headers: await headers() },
      liveEnv({ OWNER_TIME_ZONE: "Asia/Jerusalem" }),
    );
    expect(checkInViewSchema.parse(await response.json()).date).toBe(
      "2026-12-22",
    );
  });

  it("works out recovery from stored HRV and resting HR", async () => {
    const env = liveEnv();
    for (let day = 1; day <= 21; day++) {
      const date = `2026-12-${String(day).padStart(2, "0")}`;
      await env.DB.prepare(
        "INSERT INTO daily_logs (date, hrv_ms, resting_hr_bpm, updated_at_utc) VALUES (?, ?, ?, ?)",
      )
        .bind(date, 60, 50, "2026-12-21T00:00:00Z")
        .run();
    }
    const { view } = await getToday(env);
    expect(view.recovery).toEqual({
      hrv7dMs: 60,
      hrvBaselineMs: 60,
      restingHrBpm: 50,
      restingHrBaselineBpm: 50,
    });
  });

  it("requires login", async () => {
    expect(
      (await app.request("/api/v1/checkin/today", {}, liveEnv())).status,
    ).toBe(401);
  });
});

describe("PUT /api/v1/checkin/:date", () => {
  it("saves the fields sent and leaves the others alone", async () => {
    const env = liveEnv();
    expect((await put(env, "2026-12-21", { feel: 4 })).status).toBe(200);
    expect(
      (
        await put(env, "2026-12-21", {
          bodyweightKg: 70.4,
          morningProtocolDone: true,
        })
      ).status,
    ).toBe(200);
    const { view } = await getToday(env);
    expect(view.checkIn).toEqual({
      feel: 4,
      morningProtocolDone: true,
      fuelTargetHit: null,
      deepWorkBlocks: null,
      bodyweightKg: 70.4,
    });
  });

  it("returns the saved check-in", async () => {
    const response = await put(liveEnv(), "2026-12-21", { deepWorkBlocks: 2 });
    expect(await response.json()).toMatchObject({
      deepWorkBlocks: 2,
      feel: null,
    });
  });

  it("can clear a field by sending null", async () => {
    const env = liveEnv();
    await put(env, "2026-12-21", { fuelTargetHit: true });
    await put(env, "2026-12-21", { fuelTargetHit: null });
    expect((await getToday(env)).view.checkIn.fuelTargetHit).toBeNull();
  });

  it("keeps synced HRV when the check-in is saved", async () => {
    const env = liveEnv();
    await env.DB.prepare(
      "INSERT INTO daily_logs (date, hrv_ms, updated_at_utc) VALUES (?, ?, ?)",
    )
      .bind("2026-12-21", 61, "x")
      .run();
    await put(env, "2026-12-21", { feel: 3 });
    expect(
      await env.DB.prepare("SELECT hrv_ms FROM daily_logs WHERE date = ?")
        .bind("2026-12-21")
        .first(),
    ).toEqual({ hrv_ms: 61 });
  });

  it("accepts a late check-in for an earlier day", async () => {
    expect((await put(liveEnv(), "2026-12-19", { feel: 3 })).status).toBe(200);
  });

  it("refuses a day in the future", async () => {
    expect((await put(liveEnv(), "2026-12-22", { feel: 3 })).status).toBe(400);
  });

  it("refuses dates that aren't real", async () => {
    expect((await put(liveEnv(), "2026-02-30", { feel: 3 })).status).toBe(400);
    expect((await put(liveEnv(), "today", { feel: 3 })).status).toBe(400);
  });

  it("refuses values out of range and unknown fields", async () => {
    const env = liveEnv();
    expect((await put(env, "2026-12-21", { feel: 6 })).status).toBe(400);
    expect((await put(env, "2026-12-21", { bodyweightKg: 5 })).status).toBe(
      400,
    );
    expect((await put(env, "2026-12-21", { hrvMs: 80 })).status).toBe(400);
    expect((await put(env, "2026-12-21", "not json")).status).toBe(400);
  });

  it("requires login", async () => {
    const response = await app.request(
      "/api/v1/checkin/2026-12-21",
      { method: "PUT", body: "{}" },
      liveEnv(),
    );
    expect(response.status).toBe(401);
  });
});
