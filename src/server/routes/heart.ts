import { Hono } from "hono";
import { addDays } from "../../core/dates";
import { garminSyncDue } from "../../core/schedule";
import type { GarminSyncResult, HeartView, SyncStatus } from "../../core/heart-view";
import type { Bindings } from "../app";
import { bytesEqual } from "../auth/encoding";
import { loadRecoveryHistory } from "../db/checkins";
import { lastSyncedAt, loadCardioSessions, loadLiftDates, recordSync, upsertCardioSessions, upsertRecoveryDays } from "../db/heart";
import { loadUpdateSchedule } from "../db/update-schedule";
import { garminPayloadSchema, readGarminPayload } from "../garmin/garmin-payload";
import { BAD_TIME_ZONE, ownerDay, type AppContext } from "../owner-day";

// 30 days shown, plus 30 before them so the first day shown has a full baseline.
const RECOVERY_DAYS_LOADED = 60;
const MAX_SYNC_BYTES = 5 * 1024 * 1024;
const MIN_SYNC_TOKEN_LENGTH = 32;
export const GARMIN = "garmin";
export const LIFTTRACK = "lifttrack";

/** The sync job proves itself with SYNC_TOKEN, not the owner's cookie, because it runs unattended on the owner's PC. So does the check after a deploy. */
export function hasSyncToken(c: AppContext): boolean {
  if (c.env.DEMO_MODE === "true") return true;
  const expected = c.env.SYNC_TOKEN;
  const sent = c.req.header("Authorization")?.replace(/^Bearer /, "");
  if (!expected || expected.length < MIN_SYNC_TOKEN_LENGTH || !sent) return false;
  const encoder = new TextEncoder();
  return bytesEqual(encoder.encode(sent), encoder.encode(expected));
}

/** Bad JSON becomes null, which the schema then refuses with a 400. */
function parseJsonOrNull(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function heartRoutes(now: () => Date) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.get("/heart", async (c) => {
    const today = ownerDay(c, now());
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const [sessions, recovery, garminSyncedAtUtc] = await Promise.all([
      loadCardioSessions(c.env.DB),
      loadRecoveryHistory(c.env.DB, addDays(today, -(RECOVERY_DAYS_LOADED - 1)), today),
      lastSyncedAt(c.env.DB, GARMIN),
    ]);
    const firstDate = sessions[0]?.date ?? today;
    const view: HeartView = { today, sessions, recovery, liftDates: await loadLiftDates(c.env.DB, firstDate), garminSyncedAtUtc };
    return c.json(view);
  });

  routes.get("/sync/status", async (c) => {
    const [garmin, lifttrack] = await Promise.all([lastSyncedAt(c.env.DB, GARMIN), lastSyncedAt(c.env.DB, LIFTTRACK)]);
    const status: SyncStatus = {
      garminSyncedAtUtc: garmin,
      liftsImportedAtUtc: lifttrack,
    };
    return c.json(status);
  });

  routes.get("/sync/garmin/due", async (c) => {
    if (!hasSyncToken(c)) return c.json({ error: "Sync token missing or wrong" }, 401);
    const [schedule, lastSync] = await Promise.all([loadUpdateSchedule(c.env.DB), lastSyncedAt(c.env.DB, GARMIN)]);
    return c.json({ due: garminSyncDue(lastSync, now(), schedule.garminEveryHours), everyHours: schedule.garminEveryHours });
  });

  routes.post("/sync/garmin", async (c) => {
    if (!hasSyncToken(c)) return c.json({ error: "Sync token missing or wrong" }, 401);
    const timeZone = c.env.OWNER_TIME_ZONE;
    if (ownerDay(c, now()) === null) return c.json(BAD_TIME_ZONE, 500);
    const text = await c.req.text();
    if (text.length > MAX_SYNC_BYTES) return c.json({ error: "Send at most 5 MB per sync" }, 413);
    const payload = garminPayloadSchema.safeParse(parseJsonOrNull(text));
    if (!payload.success) return c.json({ error: "Expected { dailySummaries, sleep, hrv, activities }" }, 400);
    const result = readGarminPayload(payload.data, timeZone);
    await upsertRecoveryDays(c.env.DB, result.days, now());
    await upsertCardioSessions(c.env.DB, result.sessions);
    await recordSync(c.env.DB, GARMIN, now());
    const body: GarminSyncResult = { days: result.days.length, sessions: result.sessions.length, otherSports: result.otherSports, skipped: result.skipped };
    return c.json(body);
  });

  return routes;
}
