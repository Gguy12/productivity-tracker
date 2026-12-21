import type { Suggestion } from "../core/calendar";
import { calendarWeekSchema, createdEventSchema, type CalendarWeek } from "../core/calendar-view";
import { weekHistorySchema, type WeekHistoryEntry } from "../core/week";
import { homeViewSchema, type HomeView } from "../core/home-view";
import type { ReminderKind, ReminderSettings } from "../core/reminders";
import { refreshResultSchema, scheduleSchema, type RefreshResult, type Schedule } from "../core/schedule";
import { weekBoardViewSchema, type WeekBoardView } from "../core/week-board";
import { workSessionSchema, workViewSchema, type SessionReview, type WorkKind, type WorkSession, type WorkView } from "../core/work";
import { remindersViewSchema, type RemindersView } from "../core/reminders-view";
import { heartViewSchema, syncStatusSchema, type HeartView, type SyncStatus } from "../core/heart-view";
import { z } from "zod";
import {
  liftTrackStatusSchema,
  liftTrackSyncResultSchema,
  type LiftTrackStatus,
  type LiftTrackSyncResult,
} from "../core/lifttrack-view";
import { checkInSchema, checkInViewSchema, type CheckIn, type CheckInPatch, type CheckInView } from "../core/checkin";
import { importResultSchema, liftsViewSchema, type ImportResult, type LiftsView } from "../core/lifts-view";
import type { MuscleGroup, TargetBand } from "../core/lifts";

export type Session = { kind: "signed-in"; demo: boolean } | { kind: "signed-out" };

const sessionSchema = z.object({ demo: z.boolean() });

export async function fetchSession(): Promise<Session> {
  const response = await fetch("/api/v1/me");
  if (response.status === 401) return { kind: "signed-out" };
  if (!response.ok) throw new Error(`Session request failed with status ${response.status}`);
  return {
    kind: "signed-in",
    demo: sessionSchema.parse(await response.json()).demo,
  };
}

export async function signOut(): Promise<void> {
  const response = await fetch("/api/v1/auth/sign-out", { method: "POST" });
  if (!response.ok) throw new Error(`Sign-out failed with status ${response.status}`);
}

export async function deleteAllData(): Promise<void> {
  const response = await fetch("/api/v1/data", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  if (!response.ok) throw new Error(`Delete failed with status ${response.status}`);
}

export async function fetchCheckIn(): Promise<CheckInView> {
  const response = await fetch("/api/v1/checkin/today");
  if (!response.ok) throw new Error(`Check-in request failed with status ${response.status}`);
  return checkInViewSchema.parse(await response.json());
}

/** The server refused the check-in as invalid, so sending it again won't help. */
export class CheckInRejectedError extends Error {
  override name = "CheckInRejectedError";
}

export async function saveCheckIn(date: string, patch: CheckInPatch): Promise<CheckIn> {
  const response = await fetch(`/api/v1/checkin/${date}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (response.status === 400) throw new CheckInRejectedError(await response.text());
  if (!response.ok) throw new Error(`Saving the check-in failed with status ${response.status}`);
  return checkInSchema.parse(await response.json());
}

export async function fetchLifts(): Promise<LiftsView> {
  const response = await fetch("/api/v1/lifts");
  if (!response.ok) throw new Error(`Lifts request failed with status ${response.status}`);
  return liftsViewSchema.parse(await response.json());
}

/** Sends a LiftTrack CSV export. A refused file comes back as its reason, not as an exception. */
export async function importLiftTrackCsv(csv: string): Promise<ImportResult | { error: string }> {
  const response = await fetch("/api/v1/lifts/import", { method: "POST", headers: { "Content-Type": "text/csv" }, body: csv });
  if (response.status === 400 || response.status === 413) {
    return z.object({ error: z.string() }).parse(await response.json());
  }
  if (!response.ok) throw new Error(`Import failed with status ${response.status}`);
  return importResultSchema.parse(await response.json());
}

async function putJson(url: string, body: unknown): Promise<void> {
  const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`Saving ${url} failed with status ${response.status}`);
}

export function saveMuscleGroup(exerciseName: string, muscleGroup: MuscleGroup): Promise<void> {
  return putJson(`/api/v1/lifts/muscle-groups/${encodeURIComponent(exerciseName)}`, { muscleGroup });
}

export function saveTargetBand(group: MuscleGroup, band: TargetBand): Promise<void> {
  return putJson(`/api/v1/lifts/targets/${group}`, band);
}

export async function fetchHeart(): Promise<HeartView> {
  const response = await fetch("/api/v1/heart");
  if (!response.ok) throw new Error(`Heart request failed with status ${response.status}`);
  return heartViewSchema.parse(await response.json());
}

export async function fetchHome(): Promise<HomeView> {
  const response = await fetch("/api/v1/home");
  if (!response.ok) throw new Error(`Home request failed with status ${response.status}`);
  return homeViewSchema.parse(await response.json());
}

export async function fetchCalendarWeek(): Promise<CalendarWeek> {
  const response = await fetch("/api/v1/calendar/week");
  if (!response.ok) throw new Error(`Calendar request failed with status ${response.status}`);
  return calendarWeekSchema.parse(await response.json());
}

/** Adds one event the owner confirmed. A refusal comes back as its reason, not as an exception. */
export async function addCalendarEvent(event: Pick<Suggestion, "title" | "startUtc" | "endUtc">): Promise<{ link: string | null } | { error: string }> {
  const response = await fetch("/api/v1/calendar/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: event.title,
      startUtc: event.startUtc,
      endUtc: event.endUtc,
      confirmed: true,
    }),
  });
  const body: unknown = await response.json();
  if (response.ok) return createdEventSchema.parse(body);
  return {
    error: z.object({ error: z.string() }).catch({ error: "Adding the event failed" }).parse(body).error,
  };
}

export async function disconnectCalendar(): Promise<void> {
  const response = await fetch("/api/v1/calendar/link", { method: "DELETE" });
  if (!response.ok) throw new Error(`Disconnecting the calendar failed with status ${response.status}`);
}

export async function fetchSyncStatus(): Promise<SyncStatus> {
  const response = await fetch("/api/v1/sync/status");
  if (!response.ok) throw new Error(`Sync status request failed with status ${response.status}`);
  return syncStatusSchema.parse(await response.json());
}

export async function fetchWeekHistory(): Promise<WeekHistoryEntry[]> {
  const response = await fetch("/api/v1/weeks/history");
  if (!response.ok) throw new Error(`Week history request failed with status ${response.status}`);
  return weekHistorySchema.parse(await response.json()).weeks;
}

export async function fetchLiftTrackStatus(): Promise<LiftTrackStatus> {
  const response = await fetch("/api/v1/lifttrack/status");
  if (!response.ok) throw new Error(`LiftTrack status request failed with status ${response.status}`);
  return liftTrackStatusSchema.parse(await response.json());
}

export async function syncLiftTrackNow(): Promise<LiftTrackSyncResult> {
  const response = await fetch("/api/v1/lifttrack/sync", { method: "POST" });
  if (!response.ok) throw new Error(`LiftTrack sync request failed with status ${response.status}`);
  return liftTrackSyncResultSchema.parse(await response.json());
}

export async function disconnectLiftTrack(): Promise<void> {
  const response = await fetch("/api/v1/lifttrack/link", { method: "DELETE" });
  if (!response.ok) throw new Error(`LiftTrack disconnect failed with status ${response.status}`);
}

export async function fetchReminders(): Promise<RemindersView> {
  const response = await fetch("/api/v1/reminders");
  if (!response.ok) throw new Error(`Reminders request failed with status ${response.status}`);
  return remindersViewSchema.parse(await response.json());
}

export function saveReminderSettings(settings: ReminderSettings): Promise<void> {
  return putJson("/api/v1/reminders/settings", settings);
}

async function sendDevice(method: "POST" | "DELETE", endpoint: string): Promise<void> {
  const response = await fetch("/api/v1/reminders/devices", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint }) });
  if (!response.ok) throw new Error(`Reminder device ${method} failed with status ${response.status}`);
}

export const addReminderDevice = (endpoint: string) => sendDevice("POST", endpoint);
export const removeReminderDevice = (endpoint: string) => sendDevice("DELETE", endpoint);

export async function fetchSchedule(): Promise<Schedule> {
  const response = await fetch("/api/v1/schedule");
  if (!response.ok) throw new Error(`Update times request failed with status ${response.status}`);
  return scheduleSchema.parse(await response.json());
}

export function saveSchedule(schedule: Schedule): Promise<void> {
  return putJson("/api/v1/schedule", schedule);
}

export async function refreshAll(): Promise<RefreshResult> {
  const response = await fetch("/api/v1/sync/refresh", { method: "POST" });
  if (!response.ok) throw new Error(`Refresh failed with status ${response.status}`);
  return refreshResultSchema.parse(await response.json());
}

export async function fetchWeekBoard(weekStart: string | null): Promise<WeekBoardView> {
  const response = await fetch(weekStart === null ? "/api/v1/week/board" : `/api/v1/week/board?week=${weekStart}`);
  if (!response.ok) throw new Error(`Week request failed with status ${response.status}`);
  return weekBoardViewSchema.parse(await response.json());
}

/** Removes one event the app added, after the owner confirmed it. A refusal comes back as its reason. */
export async function removeCalendarEvent(eventId: string): Promise<{ removed: true } | { error: string }> {
  const response = await fetch(`/api/v1/calendar/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirmed: true }),
  });
  if (response.ok) return { removed: true };
  const body: unknown = await response.json().catch(() => null);
  return { error: z.object({ error: z.string() }).catch({ error: "Removing the event failed" }).parse(body).error };
}

export async function fetchWork(): Promise<WorkView> {
  const response = await fetch("/api/v1/work");
  if (!response.ok) throw new Error(`Work request failed with status ${response.status}`);
  return workViewSchema.parse(await response.json());
}

/** Starts the timer of one planned session or task. A refusal, such as another timer running, comes back as its reason. */
export async function startWork(start: { weekStart: string; kind: WorkKind; itemId: string }): Promise<WorkSession | { error: string }> {
  const response = await fetch("/api/v1/work/sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(start) });
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return workSessionSchema.parse(body);
  return { error: z.object({ error: z.string() }).catch({ error: "Starting the timer failed" }).parse(body).error };
}

export async function finishWork(id: number): Promise<WorkSession> {
  const response = await fetch(`/api/v1/work/sessions/${id}/finish`, { method: "POST" });
  if (!response.ok) throw new Error(`Finishing the timer failed with status ${response.status}`);
  return workSessionSchema.parse(await response.json());
}

export function saveWorkReview(id: number, review: SessionReview): Promise<void> {
  return putJson(`/api/v1/work/sessions/${id}/review`, review);
}

export async function cancelWork(id: number): Promise<void> {
  const response = await fetch(`/api/v1/work/sessions/${id}`, { method: "DELETE" });
  if (!response.ok) throw new Error(`Cancelling the timer failed with status ${response.status}`);
}

/** Tells the server the owner reached the place of a reminder; it sends that reminder if it is still needed today. */
export async function reportArrival(kind: ReminderKind): Promise<void> {
  const response = await fetch("/api/v1/reminders/arrived", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind }) });
  if (!response.ok) throw new Error(`Arrival report failed with status ${response.status}`);
}

const foundPlacesSchema = z.object({ places: z.array(z.object({ lat: z.number(), lng: z.number(), name: z.string(), address: z.string() })) });
export type FoundPlace = z.infer<typeof foundPlacesSchema>["places"][number];

/** Searches places by name for the map picker. A refusal, such as searching too often, comes back as its reason. */
export async function searchPlaces(query: string): Promise<FoundPlace[] | { error: string }> {
  const response = await fetch(`/api/v1/places/search?${new URLSearchParams({ q: query }).toString()}`);
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return foundPlacesSchema.parse(body).places;
  return { error: z.object({ error: z.string() }).catch({ error: "Place search failed" }).parse(body).error };
}

const calendarSyncSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("done"), added: z.number(), moved: z.number(), removed: z.number(), noRoom: z.number() }),
  z.object({ status: z.enum(["off", "not-connected", "expired", "failed"]) }),
]);
export type CalendarSync = z.infer<typeof calendarSyncSchema>;

/** Puts LiftTrack's scheduled workouts in Google Calendar now, if automatic adding is on. */
export async function syncCalendarWorkouts(): Promise<CalendarSync> {
  const response = await fetch("/api/v1/calendar/auto-sync", { method: "POST" });
  if (!response.ok) throw new Error(`Calendar sync failed with status ${response.status}`);
  return calendarSyncSchema.parse(await response.json());
}
