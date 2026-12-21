import { freeSlot, zonedTimeToUtc, type BusyBlock } from "../core/calendar";
import { addDays, isValidTimeZone, localDateKey } from "../core/dates";
import { workoutGroup } from "../core/move-advice";
import type { Bindings } from "./app";
import { deleteCalendarWorkout, loadCalendarWorkouts, saveCalendarWorkout } from "./db/calendar-workouts";
import { loadSchedule } from "./db/lifttrack";
import { loadUpdateSchedule } from "./db/update-schedule";
import { deleteAppEvent, insertEvent, listEvents } from "./google/google-calendar";
import { linkedToken } from "./google/calendar-token";

// Two weeks ahead, the same reach as the LiftTrack schedule pull.
const AHEAD_DAYS = 13;
const DESCRIPTION = "Added by Productivity Tracker from your LiftTrack schedule. Turn this off in the app's Plan tab.";

export type CalendarSync =
  | { status: "off" | "not-connected" | "expired" | "failed" }
  | { status: "done"; added: number; removed: number; noRoom: number };

const keyOf = (w: { date: string; workoutName: string }) => `${w.date}|${w.workoutName}`;

/**
 * With automatic adding on, puts each LiftTrack workout from today to two weeks ahead into Google Calendar at the
 * first free time that day, once, and removes the app's own event when LiftTrack no longer has that workout.
 * The owner's own events are never changed.
 */
export async function syncWorkoutsToCalendar(env: Bindings, fetcher: typeof fetch, now: Date): Promise<CalendarSync> {
  if (!(await loadUpdateSchedule(env.DB)).calendarAutoAdd) return { status: "off" };
  if (!isValidTimeZone(env.OWNER_TIME_ZONE)) return { status: "failed" };
  const token = await linkedToken(env, fetcher);
  if (token === null) return { status: "not-connected" };
  if (!token.ok) return { status: token.problem };

  const today = localDateKey(now, env.OWNER_TIME_ZONE);
  const end = addDays(today, AHEAD_DAYS);
  const [scheduled, stored] = await Promise.all([loadSchedule(env.DB, today), loadCalendarWorkouts(env.DB, today)]);
  const wanted = scheduled.filter((w) => w.date <= end);
  const wantedKeys = new Set(wanted.map(keyOf));
  const storedKeys = new Set(stored.map((s) => s.workoutKey));

  let removed = 0;
  for (const gone of stored.filter((s) => !wantedKeys.has(s.workoutKey))) {
    const result = await deleteAppEvent(fetcher, token.value, gone.eventId);
    if (!result.ok) return { status: result.problem };
    await deleteCalendarWorkout(env.DB, gone.workoutKey);
    if (result.value === "deleted") removed += 1;
  }

  const toAdd = wanted.filter((w) => !storedKeys.has(keyOf(w)));
  if (toAdd.length === 0) return { status: "done", added: 0, removed, noRoom: 0 };
  const events = await listEvents(fetcher, token.value, now.toISOString(), zonedTimeToUtc(addDays(end, 1), 0, env.OWNER_TIME_ZONE).toISOString());
  if (!events.ok) return { status: events.problem };
  const taken: BusyBlock[] = [];
  let added = 0;
  let noRoom = 0;
  for (const workout of toAdd) {
    const kind = workoutGroup(workout.workoutName) === "cardio" ? "cardio" : "lift";
    const slot = freeSlot(workout.date, kind, workout.workoutName, { now, timeZone: env.OWNER_TIME_ZONE, busy: events.value.events }, taken);
    if (slot === null) {
      noRoom += 1;
      continue;
    }
    const created = await insertEvent(fetcher, token.value, slot, DESCRIPTION);
    if (!created.ok) return { status: created.problem };
    await saveCalendarWorkout(env.DB, { workoutKey: keyOf(workout), date: workout.date, eventId: created.value.id });
    taken.push(slot);
    added += 1;
  }
  return { status: "done", added, removed, noRoom };
}

/** One log line per run, so a calendar that stopped updating shows up in the Worker logs. */
export function logCalendarSync(result: CalendarSync): void {
  if (result.status === "done") console.log(`Calendar workouts: ${result.added} added, ${result.removed} removed, ${result.noRoom} without room`);
  else if (result.status !== "off") console.warn(`Calendar workouts: ${result.status}`);
}
