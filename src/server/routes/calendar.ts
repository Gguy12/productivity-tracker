import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { suggestWorkouts, suggestionSchema, zonedTimeToUtc } from "../../core/calendar";
import type { CalendarWeek } from "../../core/calendar-view";
import { addDays, isDateKey, weekStartOf } from "../../core/dates";
import { liftSessions } from "../../core/signals";
import { weekBoard, type BoardEvent, type WeekBoardView } from "../../core/week-board";
import { STARTER_TARGETS } from "../../core/week";
import type { Bindings } from "../app";
import { toBase64Url } from "../auth/encoding";
import { signInSettings } from "../auth/settings";
import { seal, unseal } from "../auth/token-box";
import { deleteCalendarLink, loadCalendarLink, saveCalendarLink } from "../db/calendar-link";
import { loadCardioSessions } from "../db/heart";
import { loadSets } from "../db/lifts";
import { loadSchedule } from "../db/lifttrack";
import { loadPlan } from "../db/weeks";
import { accessToken, CALENDAR_SCOPES, deleteAppEvent, insertEvent, listEvents, revoke, type CalendarResult } from "../google/google-calendar";
import { googleConsentUrl, signedInEmailFromCode } from "../google/google-sign-in";
import { BAD_TIME_ZONE, ownerDay, type AppContext } from "../owner-day";

const STATE_COOKIE = "calendar_state";
const STATE_PATH = "/api/v1/auth";
const CONNECT_WINDOW_SEC = 10 * 60;
const MAX_EVENT_MS = 3 * 3600 * 1000;

function callbackUrl(c: AppContext): string {
  return `${new URL(c.req.url).origin}/api/v1/auth/google/calendar/callback`;
}

/** An access token for the stored link, or why there is none. */
async function linkedToken(env: Bindings, fetcher: typeof fetch): Promise<CalendarResult<string> | null> {
  const settings = signInSettings(env);
  const link = await loadCalendarLink(env.DB);
  if (!settings || !link) return null;
  const refreshToken = await unseal(settings.sessionSecret, link.refreshTokenSealed);
  if (refreshToken === null) return { ok: false, problem: "expired", detail: "stored token can't be opened" };
  return accessToken({ fetch: fetcher, clientId: settings.clientId, clientSecret: settings.clientSecret }, refreshToken);
}

/** Drops the calendar link here and, where possible, at Google. Used by disconnect and by delete-all. */
export async function forgetCalendar(env: Bindings, fetcher: typeof fetch): Promise<void> {
  const settings = signInSettings(env);
  const link = await loadCalendarLink(env.DB);
  if (settings && link) {
    const refreshToken = await unseal(settings.sessionSecret, link.refreshTokenSealed);
    if (refreshToken !== null && !(await revoke(fetcher, refreshToken))) console.warn("Google did not confirm the calendar access was revoked");
  }
  await deleteCalendarLink(env.DB);
}

const confirmedSchema = z.object({ confirmed: z.literal(true) });
const eventRequestSchema = suggestionSchema.pick({ title: true, startUtc: true, endUtc: true }).extend({ confirmed: z.literal(true) });

export function calendarRoutes({ now, fetch: fetcher }: { now: () => Date; fetch: typeof fetch }) {
  const routes = new Hono<{ Bindings: Bindings }>();

  // Needs login: only the signed-in owner can start linking a calendar.
  routes.get("/auth/google/calendar", (c) => {
    const settings = signInSettings(c.env);
    if (!settings) return c.json({ error: "Sign-in is not set up" }, 503);
    const state = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    // Lax: the browser must send it back when Google redirects to the callback.
    setCookie(c, STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "Lax", path: STATE_PATH, maxAge: CONNECT_WINDOW_SEC });
    return c.redirect(googleConsentUrl({ clientId: settings.clientId, redirectUri: callbackUrl(c), state, scopes: CALENDAR_SCOPES }), 302);
  });

  // Public (Google redirects here without the Strict session cookie); the state cookie proves the owner started it.
  routes.get("/auth/google/calendar/callback", async (c) => {
    const settings = signInSettings(c.env);
    if (!settings) return c.json({ error: "Sign-in is not set up" }, 503);
    const expectedState = getCookie(c, STATE_COOKIE);
    deleteCookie(c, STATE_COOKIE, { path: STATE_PATH, secure: true });
    const code = c.req.query("code");
    if (!expectedState || c.req.query("state") !== expectedState || !code) {
      console.warn("Calendar link refused: missing or mismatched state");
      return c.redirect("/?calendar=failed#kickoff", 302);
    }
    const result = await signedInEmailFromCode({
      fetch: fetcher,
      clientId: settings.clientId,
      clientSecret: settings.clientSecret,
      redirectUri: callbackUrl(c),
      code,
      nowSec: Math.floor(now().getTime() / 1000),
    });
    if (!result.ok || result.email.toLowerCase() !== settings.ownerEmail.toLowerCase() || result.refreshToken === null) {
      console.warn(`Calendar link refused: ${result.ok ? "wrong account or no refresh token" : result.reason}`);
      return c.redirect("/?calendar=failed#kickoff", 302);
    }
    await saveCalendarLink(c.env.DB, await seal(settings.sessionSecret, result.refreshToken), now());
    return c.redirect("/#kickoff", 302);
  });

  routes.get("/calendar/week", async (c) => {
    const instant = now();
    const today = ownerDay(c, instant);
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const token = await linkedToken(c.env, fetcher);
    if (token === null) return c.json({ status: "not-connected" } satisfies CalendarWeek);
    if (!token.ok) {
      console.warn(`Calendar unavailable: ${token.detail}`);
      return c.json({ status: token.problem } satisfies CalendarWeek);
    }
    const weekStart = weekStartOf(today);
    const weekEnd = addDays(weekStart, 6);
    const fromUtc = instant.toISOString();
    const toUtc = zonedTimeToUtc(addDays(weekEnd, 1), 0, c.env.OWNER_TIME_ZONE).toISOString();
    const [events, sets, sessions, plan] = await Promise.all([
      listEvents(fetcher, token.value, fromUtc, toUtc),
      loadSets(c.env.DB, weekStart),
      loadCardioSessions(c.env.DB),
      loadPlan(c.env.DB, weekStart),
    ]);
    if (!events.ok) {
      console.warn(`Calendar unavailable: ${events.detail}`);
      return c.json({ status: events.problem } satisfies CalendarWeek);
    }
    const targets = (plan ?? { targets: STARTER_TARGETS }).targets;
    const suggestions = suggestWorkouts({
      now: instant,
      today,
      timeZone: c.env.OWNER_TIME_ZONE,
      targets,
      liftDates: sets.filter((s) => s.setType === "WORKING").map((s) => s.date),
      cardioDates: sessions.map((s) => s.date),
      busy: events.value.events,
    });
    const week: CalendarWeek = {
      status: "connected",
      timeZone: c.env.OWNER_TIME_ZONE,
      events: events.value.events,
      unreadableEvents: events.value.unreadable,
      suggestions,
      targetsFromPlan: plan !== null,
    };
    return c.json(week);
  });

  routes.post("/calendar/events", async (c) => {
    const body = eventRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: "Send { title, startUtc, endUtc, confirmed: true } for one confirmed event" }, 400);
    const startMs = Date.parse(body.data.startUtc);
    const endMs = Date.parse(body.data.endUtc);
    if (endMs <= startMs || endMs - startMs > MAX_EVENT_MS || startMs < now().getTime()) {
      return c.json({ error: "The event must be in the future and last at most 3 hours" }, 400);
    }
    const token = await linkedToken(c.env, fetcher);
    if (token === null) return c.json({ error: "Calendar is not connected" }, 409);
    if (!token.ok) return c.json({ error: "Calendar access expired. Connect it again." }, 409);
    const created = await insertEvent(fetcher, token.value, body.data);
    if (!created.ok) {
      console.warn(`Adding the event failed: ${created.detail}`);
      return c.json({ error: created.problem === "expired" ? "Calendar access expired. Connect it again." : "Google Calendar refused the event" }, 502);
    }
    return c.json(created.value, 201);
  });

  // The week view: the 7 days of a week with the plan, what was done, and the calendar where it can be read.
  routes.get("/week/board", async (c) => {
    const instant = now();
    const today = ownerDay(c, instant);
    if (today === null) return c.json(BAD_TIME_ZONE, 500);
    const asked = c.req.query("week");
    if (asked !== undefined && (!isDateKey(asked) || weekStartOf(asked) !== asked)) return c.json({ error: "week must be a Sunday, as YYYY-MM-DD" }, 400);
    const weekStart = asked ?? weekStartOf(today);
    const weekEnd = addDays(weekStart, 6);
    const timeZone = c.env.OWNER_TIME_ZONE;
    const [scheduled, sets, sessions, token] = await Promise.all([
      loadSchedule(c.env.DB, weekStart),
      loadSets(c.env.DB, weekStart),
      loadCardioSessions(c.env.DB),
      linkedToken(c.env, fetcher),
    ]);
    let calendar: WeekBoardView["calendar"] = "not-connected";
    let events: BoardEvent[] = [];
    if (token !== null && !token.ok) calendar = token.problem;
    if (token?.ok) {
      const listed = await listEvents(fetcher, token.value, zonedTimeToUtc(weekStart, 0, timeZone).toISOString(), zonedTimeToUtc(addDays(weekEnd, 1), 0, timeZone).toISOString());
      if (listed.ok) {
        calendar = "connected";
        events = listed.value.events;
      } else {
        console.warn(`Calendar unavailable: ${listed.detail}`);
        calendar = listed.problem;
      }
    }
    const inWeek = <T extends { date: string }>(items: T[]) => items.filter((i) => i.date >= weekStart && i.date <= weekEnd);
    const view: WeekBoardView = {
      weekStart,
      today,
      timeZone,
      calendar,
      days: weekBoard({
        weekStart,
        today,
        now: instant,
        timeZone,
        scheduled: inWeek(scheduled),
        liftSessions: inWeek(liftSessions(sets)),
        cardio: inWeek(sessions),
        events,
        calendarConnected: calendar === "connected",
      }),
    };
    return c.json(view);
  });

  // Removes an event the app added, after the owner confirmed it. The owner's own events are refused.
  routes.delete("/calendar/events/:id", async (c) => {
    if (!confirmedSchema.safeParse(await c.req.json().catch(() => null)).success) return c.json({ error: "Send { confirmed: true }" }, 400);
    const token = await linkedToken(c.env, fetcher);
    if (token === null) return c.json({ error: "Calendar is not connected" }, 409);
    if (!token.ok) return c.json({ error: "Calendar access expired. Connect it again." }, 409);
    const result = await deleteAppEvent(fetcher, token.value, c.req.param("id"));
    if (!result.ok) {
      console.warn(`Removing the event failed: ${result.detail}`);
      return c.json({ error: result.problem === "expired" ? "Calendar access expired. Connect it again." : "Google Calendar refused" }, 502);
    }
    if (result.value === "not-ours") return c.json({ error: "Only events this app added can be removed here" }, 403);
    if (result.value === "gone") return c.json({ error: "That event is not in the calendar any more" }, 404);
    return c.body(null, 204);
  });

  routes.delete("/calendar/link", async (c) => {
    await forgetCalendar(c.env, fetcher);
    return c.body(null, 204);
  });

  return routes;
}
