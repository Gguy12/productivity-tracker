import { Hono } from "hono";
import type { Bindings } from "../app";
import { linkedToken } from "../google/calendar-token";
import { listEvents } from "../google/google-calendar";
import { syncLiftTrack } from "../lifttrack/lifttrack-sync";
import { hasSyncToken } from "./heart";

const DAY_MS = 24 * 3600 * 1000;

type ServiceCheck = { status: "ok" | "not-connected" } | { status: "expired" | "failed"; detail: string };

async function checkLiftTrack(env: Bindings, fetcher: typeof fetch, now: Date): Promise<ServiceCheck> {
  const result = await syncLiftTrack(env, fetcher, now);
  return result.status === "synced" ? { status: "ok" } : result;
}

async function checkCalendar(env: Bindings, fetcher: typeof fetch, now: Date): Promise<ServiceCheck> {
  const token = await linkedToken(env, fetcher);
  if (token === null) return { status: "not-connected" };
  const events = token.ok ? await listEvents(fetcher, token.value, now.toISOString(), new Date(now.getTime() + DAY_MS).toISOString()) : token;
  return events.ok ? { status: "ok" } : { status: events.problem, detail: events.detail };
}

/**
 * Run after each deploy (`npm run check:live`). Tests only meet stand-ins, so this is where a new version first proves
 * that the real services accept its requests. It runs a normal LiftTrack pull and reads one day of the calendar.
 */
export function liveCheckRoutes({ now, fetch: fetcher }: { now: () => Date; fetch: typeof fetch }) {
  const routes = new Hono<{ Bindings: Bindings }>();

  routes.post("/sync/check", async (c) => {
    if (!hasSyncToken(c)) return c.json({ error: "Sync token missing or wrong" }, 401);
    const at = now();
    const [liftTrack, calendar] = await Promise.all([checkLiftTrack(c.env, fetcher, at), checkCalendar(c.env, fetcher, at)]);
    const working = [liftTrack, calendar].every((check) => check.status === "ok" || check.status === "not-connected");
    // An error status, so the command that asked fails too.
    return c.json({ liftTrack, calendar }, working ? 200 : 502);
  });

  return routes;
}
