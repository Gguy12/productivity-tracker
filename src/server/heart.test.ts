import { describe, expect, it } from "vitest";
import { garminSyncResultSchema, heartViewSchema } from "../core/heart-view";
import { testApp } from "./testing/test-app";

const now = new Date("2026-12-21T09:00:00Z");
const SYNC_TOKEN = "sync-token-for-tests-at-least-32-chars";

const PAYLOAD = {
  dailySummaries: [{ calendarDate: "2026-12-20", restingHeartRate: 49 }],
  sleep: [
    { dailySleepDTO: { calendarDate: "2026-12-20", sleepTimeSeconds: 27000 } },
  ],
  hrv: [
    { calendarDate: "2026-12-20", lastNightAvg: 61 },
    { date: "wrong shape" },
  ],
  activities: [
    {
      summary: {
        activityId: 42,
        activityType: { typeKey: "running" },
        startTimeGMT: "2026-12-19 06:00:00",
        duration: 2400,
        distance: 8000,
        averageHR: 140,
        hrTimeInZone_2: 2400,
      },
      laps: [],
    },
  ],
};

function sync(
  app: ReturnType<typeof testApp>,
  body: unknown,
  token: string | null = SYNC_TOKEN,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return app.anonymous("/api/v1/sync/garmin", {
    method: "POST",
    body: JSON.stringify(body),
    headers,
  });
}

async function view(app: ReturnType<typeof testApp>) {
  return heartViewSchema.parse(await (await app.get("/api/v1/heart")).json());
}

describe("POST /api/v1/sync/garmin", () => {
  it("stores recovery days and runs, and reports what it skipped", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    const response = await sync(app, PAYLOAD);
    expect(response.status).toBe(200);
    const result = garminSyncResultSchema.parse(await response.json());
    expect(result).toMatchObject({ days: 1, sessions: 1, otherSports: 0 });
    expect(result.skipped).toHaveLength(1);

    const heart = await view(app);
    expect(heart.sessions.map((s) => s.activityId)).toEqual(["42"]);
    expect(heart.recovery).toContainEqual({
      date: "2026-12-20",
      hrvMs: 61,
      restingHrBpm: 49,
    });
    expect(heart.garminSyncedAtUtc).toBe("2026-12-21T09:00:00.000Z");
  });

  it("stores an activity once however often it is synced", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    await sync(app, PAYLOAD);
    await sync(app, PAYLOAD);
    expect((await view(app)).sessions).toHaveLength(1);
  });

  it("keeps the owner's check-in on a synced day", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    await app.put("/api/v1/checkin/2026-12-20", { feel: 4 });
    await sync(app, PAYLOAD);
    const exported = await (
      await app.get("/api/v1/export")
    ).json<{ tables: { daily_logs: Record<string, unknown>[] } }>();
    expect(exported.tables.daily_logs).toContainEqual(
      expect.objectContaining({
        date: "2026-12-20",
        subjective_feel: 4,
        hrv_ms: 61,
      }),
    );
  });

  it("refuses a missing or wrong sync token", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    expect((await sync(app, PAYLOAD, null)).status).toBe(401);
    expect((await sync(app, PAYLOAD, "x".repeat(40))).status).toBe(401);
  });

  it("refuses every sync while no token is set up", async () => {
    expect((await sync(testApp(now), PAYLOAD, "")).status).toBe(401);
  });

  it("refuses a body that isn't a sync payload", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    expect((await sync(app, ["not", "an", "object"])).status).toBe(400);
    const broken = await app.anonymous("/api/v1/sync/garmin", {
      method: "POST",
      body: "{",
      headers: { Authorization: `Bearer ${SYNC_TOKEN}` },
    });
    expect(broken.status).toBe(400);
  });
});

describe("GET /api/v1/heart", () => {
  it("is empty before the first sync", async () => {
    const heart = await view(testApp(now));
    expect(heart).toMatchObject({
      today: "2026-12-21",
      sessions: [],
      liftDates: [],
      garminSyncedAtUtc: null,
    });
  });

  it("needs login", async () => {
    expect((await testApp(now).anonymous("/api/v1/heart")).status).toBe(401);
  });
});

describe("GET /api/v1/sync/status", () => {
  it("says when Garmin last synced and lifts were last imported", async () => {
    const app = testApp(now, { SYNC_TOKEN });
    expect(await (await app.get("/api/v1/sync/status")).json()).toEqual({
      garminSyncedAtUtc: null,
      liftsImportedAtUtc: null,
    });
    await sync(app, PAYLOAD);
    await app.post(
      "/api/v1/lifts/import",
      "date,exercise_name,reps,weight\n2026-12-20,Squat,5,100",
      "text/csv",
    );
    expect(await (await app.get("/api/v1/sync/status")).json()).toEqual({
      garminSyncedAtUtc: "2026-12-21T09:00:00.000Z",
      liftsImportedAtUtc: "2026-12-21T09:00:00.000Z",
    });
  });
});
