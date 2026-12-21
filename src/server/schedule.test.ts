import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE } from "../core/schedule";
import { seal } from "./auth/token-box";
import { recordSync } from "./db/heart";
import { saveLiftTrackLink } from "./db/lifttrack";
import { fakeLiftTrack } from "./lifttrack/fake-lifttrack";
import { SESSION_SECRET, testApp } from "./testing/test-app";

const NOW = new Date("2026-12-24T09:00:00Z");
const SYNC_TOKEN = "sync-token-for-tests-at-least-32-chars";

const liftTrack = () =>
  fakeLiftTrack({
    tools: {
      get_user_settings: { units: "KILOGRAM", distance_unit: "km" },
      get_activities: { totals: [], activities: [] },
      get_schedule: { scheduled: [] },
      get_weekly_training_status: { week: { start: "2026-12-20", end: "2026-12-26" }, workouts: { completed: 0, goal: 4 } },
    },
  });

describe("update times", () => {
  it("starts with the default times", async () => {
    expect(await (await testApp(NOW).get("/api/v1/schedule")).json()).toEqual(DEFAULT_SCHEDULE);
  });

  it("saves the owner's times", async () => {
    const app = testApp(NOW);
    const mine = { ...DEFAULT_SCHEDULE, liftTrackEveryHours: 6, reminderTimes: { ...DEFAULT_SCHEDULE.reminderTimes, "weigh-in": { hour: 7 } } };
    expect((await app.put("/api/v1/schedule", mine)).status).toBe(200);
    expect(await (await app.get("/api/v1/schedule")).json()).toEqual(mine);
  });

  it("refuses a gap that isn't offered", async () => {
    expect((await testApp(NOW).put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, garminEveryHours: 5 })).status).toBe(400);
  });

  it("needs login", async () => {
    expect((await testApp(NOW).anonymous("/api/v1/schedule")).status).toBe(401);
  });
});

describe("refresh on opening the app", () => {
  it("pulls LiftTrack and says when each source last updated", async () => {
    const fake = liftTrack();
    const app = testApp(NOW, {}, fake.fetch);
    await saveLiftTrackLink(app.env.DB, "fake-client", await seal(SESSION_SECRET, "stored-refresh"), NOW);
    await recordSync(app.env.DB, "garmin", new Date("2026-12-24T08:00:00Z"));
    const body = await (await app.postJson("/api/v1/sync/refresh", {})).json();
    expect(body).toEqual({ liftTrack: "synced", liftTrackSyncedAtUtc: NOW.toISOString(), garminSyncedAtUtc: "2026-12-24T08:00:00.000Z" });
  });

  it("skips the pull when LiftTrack updated in the last 15 minutes", async () => {
    const app = testApp(NOW, {}, liftTrack().fetch);
    await recordSync(app.env.DB, "lifttrack", new Date("2026-12-24T08:50:00Z"));
    expect(await (await app.postJson("/api/v1/sync/refresh", {})).json()).toMatchObject({ liftTrack: "fresh", liftTrackSyncedAtUtc: "2026-12-24T08:50:00.000Z" });
  });

  it("says when LiftTrack isn't connected", async () => {
    expect(await (await testApp(NOW).postJson("/api/v1/sync/refresh", {})).json()).toMatchObject({ liftTrack: "not-connected" });
  });

  it("needs login", async () => {
    expect((await testApp(NOW).anonymous("/api/v1/sync/refresh", { method: "POST" })).status).toBe(401);
  });
});

describe("GET /api/v1/sync/garmin/due", () => {
  const ask = (app: ReturnType<typeof testApp>, token: string | null = SYNC_TOKEN) =>
    app.anonymous("/api/v1/sync/garmin/due", token === null ? {} : { headers: { Authorization: `Bearer ${token}` } });

  it("tells the Garmin job on the PC to sync once the chosen gap has passed", async () => {
    const app = testApp(NOW, { SYNC_TOKEN });
    await recordSync(app.env.DB, "garmin", new Date("2026-12-24T08:00:00Z"));
    expect(await (await ask(app)).json()).toEqual({ due: false, everyHours: 2 });
    await app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, garminEveryHours: 1 });
    expect(await (await ask(app)).json()).toEqual({ due: true, everyHours: 1 });
  });

  it("refuses a wrong or missing sync token", async () => {
    const app = testApp(NOW, { SYNC_TOKEN });
    expect((await ask(app, "wrong-token-wrong-token-wrong-token-x")).status).toBe(401);
    expect((await ask(app, null)).status).toBe(401);
  });
});
