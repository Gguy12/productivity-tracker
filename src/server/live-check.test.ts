import { describe, expect, it } from "vitest";
import { seal } from "./auth/token-box";
import { saveLiftTrackLink } from "./db/lifttrack";
import { fakeLiftTrack } from "./lifttrack/fake-lifttrack";
import { SESSION_SECRET, testApp } from "./testing/test-app";

const NOW = new Date("2026-12-24T09:00:00Z");
const SYNC_TOKEN = "sync-token-for-tests-at-least-32-chars";
const TOOLS = {
  get_user_settings: { units: "KILOGRAM" },
  get_activities: { activities: [] },
  get_schedule: { scheduled: [] },
  get_weekly_training_status: { week: { start: "2026-12-21" }, workouts: { goal: 4 } },
};

const check = (app: ReturnType<typeof testApp>, token = SYNC_TOKEN) =>
  app.anonymous("/api/v1/sync/check", { method: "POST", headers: { Authorization: `Bearer ${token}` } });

async function linkedApp(tools: Record<string, unknown>) {
  const app = testApp(NOW, { SYNC_TOKEN }, fakeLiftTrack({ tools }).fetch);
  await saveLiftTrackLink(app.env.DB, "fake-client", await seal(SESSION_SECRET, "stored-refresh"), NOW);
  return app;
}

describe("POST /api/v1/sync/check", () => {
  it("passes when the connected services accept the app's requests", async () => {
    const response = await check(await linkedApp(TOOLS));
    expect(await response.json()).toEqual({ liftTrack: { status: "ok" }, calendar: { status: "not-connected" } });
    expect(response.status).toBe(200);
  });

  it("fails with the reason when a service refuses", async () => {
    const response = await check(await linkedApp({ ...TOOLS, get_schedule: undefined }));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ liftTrack: { status: "failed", detail: "get_schedule failed: unknown tool" } });
  });

  it("refuses a wrong sync token", async () => {
    expect((await check(testApp(NOW, { SYNC_TOKEN }), "wrong-token-wrong-token-wrong-token-x")).status).toBe(401);
  });
});
