import { addDays } from "../core/dates";
import { describe, expect, it } from "vitest";
import { seal } from "./auth/token-box";
import { saveLiftTrackLink } from "./db/lifttrack";
import { fakeLiftTrack } from "./lifttrack/fake-lifttrack";
import { syncLiftTrack } from "./lifttrack/lifttrack-sync";
import { SESSION_SECRET, testApp } from "./testing/test-app";

const NOW = new Date("2026-12-21T09:00:00Z");

const pull = (id: string, startedAt: string) => ({
  activity_id: id,
  kind: "strength",
  name: "Pull",
  started_at: startedAt,
  minutes: 60,
  exercises: [
    {
      name: "Barbell Row",
      sets: [{ set_type: "WORKING", target_type: "REPS", reps: 6, weight: 70 }],
      target_sets: [{ set_type: "WORKING", target_type: "REPS", reps: 6, weight: 65 }],
    },
  ],
});

function liftTrackWith(sessions: ReturnType<typeof pull>[], tokens: "ok" | "expired" = "ok") {
  return fakeLiftTrack({
    tokens,
    tools: {
      get_user_settings: { units: "KILOGRAM", distance_unit: "km" },
      get_activities: {
        totals: [],
        activities: [
          ...sessions.map((s) => ({ activity_id: s.activity_id, kind: "strength", name: s.name, started_at: s.started_at, minutes: s.minutes })),
          { activity_id: "run-1", kind: "run", name: "Run", started_at: "2026-12-19T06:00:00.000Z", minutes: 30 },
        ],
      },
      get_activity_detail: (args: Record<string, unknown>) => sessions.find((s) => s.activity_id === args.activity_id),
      get_schedule: {
        scheduled: [
          { date: "2026-12-21", workout_names: ["Pull"], workout_ids: ["w-pull"], type: "routine" },
          { date: "2026-12-22", workout_names: ["Legs"], type: "routine" },
        ],
      },
      get_workout_detail: (args: Record<string, unknown>) => ({
        workouts: args.workout_id === "w-pull" ? [{ workout_id: "w-pull", name: "Pull", exercises: [{ name: "Pull-up", working_sets: [{ reps: 8, weight: 10 }] }] }] : [],
      }),
      get_weekly_training_status: { week: { start: "2026-12-21", end: "2026-12-27" }, workouts: { completed: 0, goal: 5 } },
    },
  });
}

async function linkedApp(liftTrack: ReturnType<typeof fakeLiftTrack>) {
  const app = testApp(NOW, {}, liftTrack.fetch);
  await saveLiftTrackLink(app.env.DB, "fake-client", await seal(SESSION_SECRET, "stored-refresh"), NOW);
  return app;
}

const rows = async (app: ReturnType<typeof testApp>, sql: string) => (await app.env.DB.prepare(sql).all()).results;

describe("connecting LiftTrack", () => {
  it("registers the app with LiftTrack and sends the owner to approve it", async () => {
    const app = testApp(NOW, {}, liftTrackWith([]).fetch);
    const response = await app.get("/api/v1/auth/lifttrack");
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("Location") ?? "");
    expect(location.origin + location.pathname).toBe("https://mcp.lifttrackapp.com/authorize");
    expect(location.searchParams.get("client_id")).toBe("fake-client");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("redirect_uri")).toBe("http://localhost/api/v1/auth/lifttrack/callback");
    expect(response.headers.get("Set-Cookie")).toMatch(/lifttrack_flow=.*HttpOnly/);
  });

  it("stores the link and pulls history when LiftTrack sends the owner back", async () => {
    const liftTrack = liftTrackWith([pull("501", "2026-12-14T17:00:00.000Z")]);
    const app = testApp(NOW, {}, liftTrack.fetch);
    const start = await app.get("/api/v1/auth/lifttrack");
    const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
    const cookie = (start.headers.get("Set-Cookie") ?? "").split(";")[0] ?? "";
    const back = await app.anonymous(`/api/v1/auth/lifttrack/callback?code=abc&state=${state ?? ""}`, { headers: { Cookie: cookie } });
    expect(back.status).toBe(302);
    expect(back.headers.get("Location")).toBe("/#account");
    expect(liftTrack.tokenRequests[0]?.get("code_verifier")).toBeTruthy();
    expect(await rows(app, "SELECT client_id FROM lifttrack_link")).toEqual([{ client_id: "fake-client" }]);
    expect(await rows(app, "SELECT activity_id FROM lift_sessions")).toEqual([{ activity_id: "501" }]);
  });

  it("refuses a callback the owner didn't start", async () => {
    const app = testApp(NOW, {}, liftTrackWith([]).fetch);
    const back = await app.anonymous("/api/v1/auth/lifttrack/callback?code=abc&state=forged");
    expect(back.headers.get("Location")).toBe("/?lifttrack=failed#account");
    expect(await rows(app, "SELECT * FROM lifttrack_link")).toEqual([]);
  });

  it("needs login to start or sync", async () => {
    const app = testApp(NOW, {}, liftTrackWith([]).fetch);
    expect((await app.anonymous("/api/v1/auth/lifttrack")).status).toBe(401);
    expect((await app.anonymous("/api/v1/lifttrack/sync", { method: "POST" })).status).toBe(401);
  });
});

describe("syncing LiftTrack", () => {
  it("stores done and planned sets, the schedule and the weekly goal", async () => {
    const app = await linkedApp(liftTrackWith([pull("501", "2026-12-14T17:00:00.000Z")]));
    const response = await app.post("/api/v1/lifttrack/sync", "", "application/json");
    expect(await response.json()).toEqual({ status: "synced", newSessions: 1, scheduled: 2 });
    expect(await rows(app, "SELECT date, exercise_name, weight_kg, reps, source FROM lift_sets")).toEqual([
      { date: "2026-12-14", exercise_name: "Barbell Row", weight_kg: 70, reps: 6, source: "lifttrack" },
    ]);
    expect(await rows(app, "SELECT exercise_name, weight_kg FROM lift_targets")).toEqual([{ exercise_name: "Barbell Row", weight_kg: 65 }]);
    expect(await rows(app, "SELECT date, workout_name FROM scheduled_workouts ORDER BY date")).toEqual([
      { date: "2026-12-21", workout_name: "Pull" },
      { date: "2026-12-22", workout_name: "Legs" },
    ]);
    expect(await rows(app, "SELECT week_start, goal FROM workout_goals")).toEqual([{ week_start: "2026-12-20", goal: 5 }]);
  });

  it("keeps the goal under the owner's new week on a Sunday, when LiftTrack is still in the week before", async () => {
    const liftTrack = liftTrackWith([]);
    const app = await linkedApp(liftTrack);
    expect(await syncLiftTrack(app.env, liftTrack.fetch, new Date("2026-12-27T09:00:00Z"))).toMatchObject({ status: "synced" });
    expect(await rows(app, "SELECT week_start, goal FROM workout_goals")).toEqual([{ week_start: "2026-12-27", goal: 5 }]);
  });

  it.each([0, 1, 2, 3, 4, 5, 6])("sends only requests LiftTrack accepts, %i days into the week", async (day) => {
    const liftTrack = liftTrackWith([pull("501", "2026-12-14T17:00:00.000Z")]);
    const app = await linkedApp(liftTrack);
    expect(await syncLiftTrack(app.env, liftTrack.fetch, new Date(`${addDays("2026-12-20", day)}T09:00:00Z`))).toMatchObject({ status: "synced" });
  });

  it("stores what each scheduled workout plans, for the Plan tab", async () => {
    const app = await linkedApp(liftTrackWith([]));
    await app.post("/api/v1/lifttrack/sync", "", "application/json");
    expect(await rows(app, "SELECT workout_name, exercises_json FROM workout_templates")).toEqual([
      { workout_name: "Pull", exercises_json: JSON.stringify([{ name: "Pull-up", sets: [{ reps: 8, weightKg: 10 }] }]) },
    ]);
  });

  it("adds nothing twice when it runs again", async () => {
    const liftTrack = liftTrackWith([pull("501", "2026-12-14T17:00:00.000Z")]);
    const app = await linkedApp(liftTrack);
    await syncLiftTrack(app.env, liftTrack.fetch, NOW);
    const again = await syncLiftTrack(app.env, liftTrack.fetch, NOW);
    expect(again).toMatchObject({ status: "synced", newSessions: 0 });
    expect(await rows(app, "SELECT COUNT(*) AS n FROM lift_sets")).toEqual([{ n: 1 }]);
    expect(liftTrack.calls.filter((c) => c.tool === "get_activity_detail")).toHaveLength(1);
  });

  it("keeps the rotated refresh token for the next run", async () => {
    const liftTrack = liftTrackWith([]);
    const app = await linkedApp(liftTrack);
    await syncLiftTrack(app.env, liftTrack.fetch, NOW);
    await syncLiftTrack(app.env, liftTrack.fetch, NOW);
    expect(liftTrack.tokenRequests.map((r) => r.get("refresh_token"))).toEqual(["stored-refresh", "fake-refresh-1"]);
  });

  it("keeps past scheduled days when the schedule moves on, so misses stay visible", async () => {
    const liftTrack = liftTrackWith([]);
    const app = await linkedApp(liftTrack);
    await syncLiftTrack(app.env, liftTrack.fetch, NOW);
    await syncLiftTrack(app.env, liftTrack.fetch, new Date("2026-12-23T09:00:00Z"));
    expect(await rows(app, "SELECT date FROM scheduled_workouts ORDER BY date")).toEqual([{ date: "2026-12-21" }, { date: "2026-12-22" }]);
  });

  it("says the link expired when LiftTrack refuses the refresh token", async () => {
    const app = await linkedApp(liftTrackWith([], "expired"));
    const response = await app.post("/api/v1/lifttrack/sync", "", "application/json");
    expect(await response.json()).toMatchObject({ status: "expired" });
  });

  it("reports a changed answer format instead of storing a guess", async () => {
    const broken = { ...pull("501", "2026-12-14T17:00:00.000Z"), started_at: "last week" };
    const app = await linkedApp(liftTrackWith([broken]));
    const response = await app.post("/api/v1/lifttrack/sync", "", "application/json");
    expect(await response.json()).toMatchObject({ status: "failed" });
    expect(await rows(app, "SELECT * FROM lift_sets")).toEqual([]);
  });

  it("says when LiftTrack isn't connected", async () => {
    const app = testApp(NOW, {}, liftTrackWith([]).fetch);
    expect(await (await app.post("/api/v1/lifttrack/sync", "", "application/json")).json()).toEqual({ status: "not-connected" });
  });

  it("forgets the link on disconnect and on delete-all, and never exports it", async () => {
    const app = await linkedApp(liftTrackWith([]));
    const exported = await (await app.get("/api/v1/export")).json<{ tables: Record<string, unknown> }>();
    expect(Object.keys(exported.tables)).not.toContain("lifttrack_link");
    expect((await app.delete("/api/v1/lifttrack/link")).status).toBe(204);
    expect(await rows(app, "SELECT * FROM lifttrack_link")).toEqual([]);
  });
});
