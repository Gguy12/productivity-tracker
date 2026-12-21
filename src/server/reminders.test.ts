import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE } from "../core/schedule";
import { remindersViewSchema, sentRemindersSchema } from "../core/reminders-view";
import { saveSchedule } from "./db/lifttrack";
import { testVapidKeys } from "./push/test-vapid-keys";
import { runReminders } from "./reminders/run-reminders";
import { testApp } from "./testing/test-app";

// 08:30 in Jerusalem on Thursday 2026-12-24.
const MORNING = new Date("2026-12-24T06:30:00Z");
const ENDPOINT = "https://push.example.com/send/device-1";

async function vapid() {
  const { keys } = await testVapidKeys();
  return { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey };
}

/** A push service that records each push and answers with `status`. */
function pushService(status = 201) {
  const pushed: string[] = [];
  const fetcher: typeof fetch = (input) => {
    pushed.push(input instanceof Request ? input.url : input.toString());
    return Promise.resolve(new Response(null, { status }));
  };
  return { fetcher, pushed };
}

async function appWithDevice(now = MORNING) {
  const app = testApp(now, { OWNER_TIME_ZONE: "Asia/Jerusalem", ...(await vapid()) });
  expect((await app.postJson("/api/v1/reminders/devices", { endpoint: ENDPOINT })).status).toBe(204);
  return app;
}

describe("reminder settings and devices", () => {
  it("starts with every reminder on and gives the browser the public key", async () => {
    const app = testApp(MORNING, { VAPID_PUBLIC_KEY: "public-key" });
    const view = remindersViewSchema.parse(await (await app.get("/api/v1/reminders")).json());
    expect(view).toEqual({ publicKey: "public-key", settings: { "weigh-in": true, "missed-workout": true, "week-start": true, "week-end": true } });
  });

  it("says reminders aren't set up when the server has no keys", async () => {
    expect(remindersViewSchema.parse(await (await testApp(MORNING).get("/api/v1/reminders")).json()).publicKey).toBeNull();
  });

  it("saves a reminder switched off", async () => {
    const app = testApp(MORNING);
    const settings = { "weigh-in": false, "missed-workout": true, "week-start": true, "week-end": true };
    expect((await app.put("/api/v1/reminders/settings", settings)).status).toBe(204);
    expect(remindersViewSchema.parse(await (await app.get("/api/v1/reminders")).json()).settings).toEqual(settings);
  });

  it("refuses settings that aren't true or false for each reminder", async () => {
    expect((await testApp(MORNING).put("/api/v1/reminders/settings", { "weigh-in": "yes" })).status).toBe(400);
  });

  it("refuses a device address that isn't https", async () => {
    expect((await testApp(MORNING).postJson("/api/v1/reminders/devices", { endpoint: "http://push.example.com/x" })).status).toBe(400);
  });

  it("needs login", async () => {
    expect((await testApp(MORNING).anonymous("/api/v1/reminders")).status).toBe(401);
    expect((await testApp(MORNING).anonymous("/api/v1/reminders/sent")).status).toBe(401);
  });

  it("never exports a device address", async () => {
    const app = await appWithDevice();
    expect(JSON.stringify(await (await app.get("/api/v1/export")).json())).not.toContain(ENDPOINT);
  });
});

describe("runReminders", () => {
  it("wakes each device once for the 08:00 weigh-in, and the device then finds the text", async () => {
    const app = await appWithDevice();
    const push = pushService();
    expect(await runReminders(app.env, push.fetcher, MORNING)).toEqual({ status: "sent", reminders: 1, devices: 1 });
    expect(push.pushed).toEqual([ENDPOINT]);
    const sent = sentRemindersSchema.parse(await (await app.get("/api/v1/reminders/sent")).json());
    expect(sent.map((r) => r.title)).toEqual(["Weigh in"]);
    expect(await runReminders(app.env, push.fetcher, new Date("2026-12-24T07:30:00Z"))).toEqual({ status: "nothing-due" });
  });

  it("sends nothing before 08:00 local time", async () => {
    const app = await appWithDevice(new Date("2026-12-24T05:30:00Z"));
    expect(await runReminders(app.env, pushService().fetcher, new Date("2026-12-24T05:30:00Z"))).toEqual({ status: "nothing-due" });
  });

  it("follows the weigh-in time the owner set", async () => {
    const early = new Date("2026-12-24T05:30:00Z");
    const app = await appWithDevice(early);
    await app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, reminderTimes: { ...DEFAULT_SCHEDULE.reminderTimes, "weigh-in": { hour: 7 } } });
    expect(await runReminders(app.env, pushService().fetcher, early)).toEqual({ status: "sent", reminders: 1, devices: 1 });
  });

  it("skips the weigh-in once one is logged", async () => {
    const app = await appWithDevice();
    await app.put("/api/v1/checkin/2026-12-24", { bodyweightKg: 72 });
    expect(await runReminders(app.env, pushService().fetcher, MORNING)).toEqual({ status: "nothing-due" });
  });

  it("names a workout missed yesterday at 09:00", async () => {
    const app = await appWithDevice();
    await app.put("/api/v1/checkin/2026-12-24", { bodyweightKg: 72 });
    await saveSchedule(app.env.DB, "2026-12-23", [{ date: "2026-12-23", workoutName: "Legs" }]);
    const nine = new Date("2026-12-24T07:00:00Z");
    expect(await runReminders(app.env, pushService().fetcher, nine)).toMatchObject({ status: "sent", reminders: 1 });
    expect(sentRemindersSchema.parse(await (await app.get("/api/v1/reminders/sent")).json())[0]?.title).toBe("Missed Legs yesterday");
  });

  it("says where to move the missed workout, keeping 2 rest days", async () => {
    const app = await appWithDevice();
    await app.put("/api/v1/checkin/2026-12-24", { bodyweightKg: 72 });
    await saveSchedule(app.env.DB, "2026-12-23", [{ date: "2026-12-23", workoutName: "Push" }]);
    await runReminders(app.env, pushService().fetcher, new Date("2026-12-24T07:00:00Z"));
    const [sent] = sentRemindersSchema.parse(await (await app.get("/api/v1/reminders/sent")).json());
    expect(sent?.body).toBe("Move it to today: you still keep 2 rest days.");
  });

  it("forgets a device the push service says is gone", async () => {
    const app = await appWithDevice();
    await runReminders(app.env, pushService(410).fetcher, MORNING);
    expect(await runReminders(app.env, pushService().fetcher, new Date("2026-12-24T08:30:00Z"))).toEqual({ status: "no-devices" });
  });

  it("marks nothing sent while no device is on, so a device added later still gets today's", async () => {
    const app = testApp(MORNING, { OWNER_TIME_ZONE: "Asia/Jerusalem", ...(await vapid()) });
    expect(await runReminders(app.env, pushService().fetcher, MORNING)).toEqual({ status: "no-devices" });
    await app.postJson("/api/v1/reminders/devices", { endpoint: ENDPOINT });
    expect(await runReminders(app.env, pushService().fetcher, MORNING)).toMatchObject({ status: "sent" });
  });

  it("does nothing until the server has its push keys", async () => {
    expect(await runReminders(testApp(MORNING).env, pushService().fetcher, MORNING)).toEqual({ status: "not-set-up" });
  });
});

describe("reminders on arriving at a place", () => {
  const HOME = { label: "Home", lat: 32.08, lng: 34.78 };
  // 06:30 in Jerusalem, before the 08:00 weigh-in.
  const EARLY = new Date("2026-12-24T04:30:00Z");

  async function appWithPlace(fetcher: typeof fetch) {
    const app = testApp(EARLY, { OWNER_TIME_ZONE: "Asia/Jerusalem", ...(await vapid()) }, fetcher);
    await app.postJson("/api/v1/reminders/devices", { endpoint: ENDPOINT });
    await app.put("/api/v1/schedule", { ...DEFAULT_SCHEDULE, reminderPlaces: { "weigh-in": HOME } });
    return app;
  }

  it("sends the weigh-in on arriving home, before its hour", async () => {
    const push = pushService();
    const app = await appWithPlace(push.fetcher);
    expect(await (await app.postJson("/api/v1/reminders/arrived", { kind: "weigh-in" })).json()).toEqual({ status: "sent", reminders: 1, devices: 1 });
    expect(push.pushed).toEqual([ENDPOINT]);
  });

  it("no longer sends it at its hour", async () => {
    const app = await appWithPlace(pushService().fetcher);
    expect(await runReminders(app.env, pushService().fetcher, MORNING)).toEqual({ status: "nothing-due" });
  });

  it("ignores an arrival for a reminder without a place", async () => {
    const app = await appWithPlace(pushService().fetcher);
    expect(await (await app.postJson("/api/v1/reminders/arrived", { kind: "week-start" })).json()).toEqual({ status: "nothing-due" });
  });

  it("refuses an unknown reminder", async () => {
    const app = await appWithPlace(pushService().fetcher);
    expect((await app.postJson("/api/v1/reminders/arrived", { kind: "nap" })).status).toBe(400);
  });

  it("needs login", async () => {
    expect((await testApp(EARLY).anonymous("/api/v1/reminders/arrived", { method: "POST" })).status).toBe(401);
  });
});
