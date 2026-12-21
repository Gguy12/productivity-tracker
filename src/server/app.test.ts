import { describe, expect, it } from "vitest";
import { todayViewSchema } from "../core/today";
import { createApp, type Bindings } from "./app";

const fixedNow = new Date("2026-12-21T09:00:00Z"); // a Monday
const app = createApp({ now: () => fixedNow });
const demoEnv: Bindings = { DEMO_MODE: "true", OWNER_TIME_ZONE: "UTC" };
const liveEnv: Bindings = { DEMO_MODE: "false", OWNER_TIME_ZONE: "UTC" };

describe("GET /api/v1/health", () => {
  it("answers without login", async () => {
    const response = await app.request("/api/v1/health", {}, liveEnv);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});

describe("GET /api/v1/today", () => {
  it("returns today's demo view in demo mode", async () => {
    const response = await app.request("/api/v1/today", {}, demoEnv);
    expect(response.status).toBe(200);
    const view = todayViewSchema.parse(await response.json());
    expect(view.date).toBe("2026-12-21");
    expect(view.workout?.name).toBe("Upper body strength");
  });

  it("uses the owner's time zone to pick the day", async () => {
    const lateMonday = createApp({ now: () => new Date("2026-12-21T23:30:00Z") });
    const response = await lateMonday.request("/api/v1/today", {}, { ...demoEnv, OWNER_TIME_ZONE: "Asia/Tokyo" });
    const view = todayViewSchema.parse(await response.json());
    expect(view.date).toBe("2026-12-22");
  });

  it("requires login when demo mode is off", async () => {
    const response = await app.request("/api/v1/today", {}, liveEnv);
    expect(response.status).toBe(401);
  });

  it("refuses to run with a bad time zone setting", async () => {
    const response = await app.request("/api/v1/today", {}, { ...demoEnv, OWNER_TIME_ZONE: "Mars/Base" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Server setting OWNER_TIME_ZONE is not a valid time zone" });
  });
});

describe("unknown API routes", () => {
  it("still require login when demo mode is off", async () => {
    const response = await app.request("/api/v1/nothing-here", {}, liveEnv);
    expect(response.status).toBe(401);
  });

  it("answer 404 when logged in or in demo mode", async () => {
    const response = await app.request("/api/v1/nothing-here", {}, demoEnv);
    expect(response.status).toBe(404);
  });
});
