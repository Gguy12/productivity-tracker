import { z } from "zod";
import type { BusyBlock } from "../../core/calendar";

// Google Calendar, with the scope the owner chose: see and change events in calendars they own.
export const CALENDAR_SCOPES = ["https://www.googleapis.com/auth/calendar.events.owned"];
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
// Marks events this app added, so they can be told apart later.
const APP_TAG = "productivity-tracker";

export type CalendarResult<T> = { ok: true; value: T } | { ok: false; problem: "expired" | "failed"; detail: string };

type Credentials = { fetch: typeof fetch; clientId: string; clientSecret: string };

const tokenSchema = z.object({ access_token: z.string() });
const timeSchema = z.object({ dateTime: z.string().optional(), date: z.string().optional() });
const eventSchema = z.object({
  id: z.string().default(""),
  summary: z.string().optional(),
  extendedProperties: z.object({ private: z.record(z.string(), z.string()).optional() }).optional(),
  status: z.string().optional(),
  transparency: z.string().optional(),
  start: timeSchema,
  end: timeSchema,
});
const eventsSchema = z.object({ items: z.array(z.unknown()).default([]) });
const createdSchema = z.object({ id: z.string(), htmlLink: z.string().optional() });

export type CalendarEvent = BusyBlock & { id: string; title: string; fromApp: boolean };

const isFromApp = (event: z.infer<typeof eventSchema>) => event.extendedProperties?.private?.app === APP_TAG;

/** A short-lived access token. Google answers invalid_grant when the owner revoked access or the link expired. */
export async function accessToken(credentials: Credentials, refreshToken: string): Promise<CalendarResult<string>> {
  const response = await credentials.fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }).toString(),
  });
  if (response.status === 400 || response.status === 401) return { ok: false, problem: "expired", detail: `token answered ${response.status}` };
  if (!response.ok) return { ok: false, problem: "failed", detail: `token answered ${response.status}` };
  const parsed = tokenSchema.safeParse(await response.json());
  return parsed.success ? { ok: true, value: parsed.data.access_token } : { ok: false, problem: "failed", detail: "unexpected token answer" };
}

/**
 * Timed events in the primary calendar between two instants. All-day events and events marked "free" don't block
 * time, as in Google Calendar itself. Events in an unexpected shape are left out and counted.
 */
export async function listEvents(fetcher: typeof fetch, token: string, fromUtc: string, toUtc: string): Promise<CalendarResult<{ events: CalendarEvent[]; unreadable: number }>> {
  const params = new URLSearchParams({ timeMin: fromUtc, timeMax: toUtc, singleEvents: "true", orderBy: "startTime", maxResults: "250" });
  const response = await fetcher(`${EVENTS_URL}?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 401) return { ok: false, problem: "expired", detail: "events answered 401" };
  if (!response.ok) return { ok: false, problem: "failed", detail: `events answered ${response.status}` };
  const body = eventsSchema.safeParse(await response.json());
  if (!body.success) return { ok: false, problem: "failed", detail: "unexpected events answer" };
  let unreadable = 0;
  const events: CalendarEvent[] = [];
  for (const item of body.data.items) {
    const event = eventSchema.safeParse(item);
    if (!event.success) {
      unreadable += 1;
      continue;
    }
    const { start, end, status, transparency, summary, id } = event.data;
    if (status === "cancelled" || transparency === "transparent" || !start.dateTime || !end.dateTime) continue;
    events.push({ id, title: summary ?? "Busy", startUtc: new Date(start.dateTime).toISOString(), endUtc: new Date(end.dateTime).toISOString(), fromApp: isFromApp(event.data) });
  }
  return { ok: true, value: { events, unreadable } };
}

export async function insertEvent(
  fetcher: typeof fetch,
  token: string,
  event: { title: string; startUtc: string; endUtc: string },
  description = "Added by Productivity Tracker after you confirmed it.",
): Promise<CalendarResult<{ id: string; link: string | null }>> {
  const response = await fetcher(EVENTS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: event.title,
      description,
      start: { dateTime: event.startUtc },
      end: { dateTime: event.endUtc },
      extendedProperties: { private: { app: APP_TAG } },
    }),
  });
  if (response.status === 401) return { ok: false, problem: "expired", detail: "insert answered 401" };
  if (!response.ok) return { ok: false, problem: "failed", detail: `insert answered ${response.status}` };
  const created = createdSchema.safeParse(await response.json());
  return created.success ? { ok: true, value: { id: created.data.id, link: created.data.htmlLink ?? null } } : { ok: false, problem: "failed", detail: "unexpected insert answer" };
}

/**
 * Removes an event, but only one this app added: the owner's own events are never touched. Answers "not-ours" for
 * an event the app didn't add, and "gone" when there is no such event.
 */
export async function deleteAppEvent(fetcher: typeof fetch, token: string, eventId: string): Promise<CalendarResult<"deleted" | "not-ours" | "gone">> {
  const url = `${EVENTS_URL}/${encodeURIComponent(eventId)}`;
  const headers = { Authorization: `Bearer ${token}` };
  const found = await fetcher(url, { headers });
  if (found.status === 401) return { ok: false, problem: "expired", detail: "event answered 401" };
  if (found.status === 404 || found.status === 410) return { ok: true, value: "gone" };
  if (!found.ok) return { ok: false, problem: "failed", detail: `event answered ${found.status}` };
  const event = eventSchema.safeParse(await found.json());
  if (!event.success) return { ok: false, problem: "failed", detail: "unexpected event answer" };
  if (!isFromApp(event.data)) return { ok: true, value: "not-ours" };
  const deleted = await fetcher(url, { method: "DELETE", headers });
  if (deleted.status === 401) return { ok: false, problem: "expired", detail: "delete answered 401" };
  if (deleted.status === 404 || deleted.status === 410) return { ok: true, value: "gone" };
  return deleted.ok ? { ok: true, value: "deleted" } : { ok: false, problem: "failed", detail: `delete answered ${deleted.status}` };
}

/** Tells Google to drop the app's access. A failure is reported; the stored link is removed either way. */
export async function revoke(fetcher: typeof fetch, refreshToken: string): Promise<boolean> {
  const response = await fetcher(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken }).toString(),
  });
  return response.ok;
}
