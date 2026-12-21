import { slotAt, workoutSlot, zonedTimeToUtc, type BusyBlock } from "../core/calendar";
import { addDays, isValidTimeZone, localDateKey } from "../core/dates";
import { workoutKind } from "../core/move-advice";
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
  | { status: "done"; added: number; moved: number; removed: number; noRoom: number };

const keyOf = (w: { date: string; workoutName: string }) => `${w.date}|${w.workoutName}`;

/**
 * With automatic adding on, puts each LiftTrack workout from today to two weeks ahead into Google Calendar once: at
 * the owner's usual time for it, or else the first free time that day. When the usual time changes, the app's event
 * moves to it; when LiftTrack no longer has the workout, the app's event goes. The owner's own events are never changed.
 */
export async function syncWorkoutsToCalendar(env: Bindings, fetcher: typeof fetch, now: Date): Promise<CalendarSync> {
  const settings = await loadUpdateSchedule(env.DB);
  if (!settings.calendarAutoAdd) return { status: "off" };
  if (!isValidTimeZone(env.OWNER_TIME_ZONE)) return { status: "failed" };
  const token = await linkedToken(env, fetcher);
  if (token === null) return { status: "not-connected" };
  if (!token.ok) return { status: token.problem };

  const timeZone = env.OWNER_TIME_ZONE;
  const today = localDateKey(now, timeZone);
  const end = addDays(today, AHEAD_DAYS);
  const [scheduled, stored] = await Promise.all([loadSchedule(env.DB, today), loadCalendarWorkouts(env.DB, today)]);
  const wanted = scheduled.filter((w) => w.date <= end);
  const wantedKeys = new Set(wanted.map(keyOf));
  const usualStart = (w: { date: string; workoutName: string }) => {
    const minute = settings.workoutTimes[w.workoutName];
    return minute === undefined ? null : slotAt(w.date, workoutKind(w.workoutName), w.workoutName, minute, timeZone).startUtc;
  };
  // An event is moved by removing it and adding it again at the new time.
  const movedKeys = new Set(
    stored.filter((s) => wantedKeys.has(s.workoutKey)).filter((s) => {
      const workout = wanted.find((w) => keyOf(w) === s.workoutKey);
      const start = workout ? usualStart(workout) : null;
      return start !== null && start !== s.startUtc;
    }).map((s) => s.workoutKey),
  );

  let removed = 0;
  for (const old of stored.filter((s) => !wantedKeys.has(s.workoutKey) || movedKeys.has(s.workoutKey))) {
    const result = await deleteAppEvent(fetcher, token.value, old.eventId);
    if (!result.ok) return { status: result.problem };
    await deleteCalendarWorkout(env.DB, old.workoutKey);
    if (result.value === "deleted" && !movedKeys.has(old.workoutKey)) removed += 1;
  }

  const keptKeys = new Set(stored.map((s) => s.workoutKey).filter((k) => !movedKeys.has(k)));
  const toAdd = wanted.filter((w) => !keptKeys.has(keyOf(w)));
  if (toAdd.length === 0) return { status: "done", added: 0, moved: 0, removed, noRoom: 0 };
  const events = await listEvents(fetcher, token.value, now.toISOString(), zonedTimeToUtc(addDays(end, 1), 0, timeZone).toISOString());
  if (!events.ok) return { status: events.problem };
  const taken: BusyBlock[] = [];
  let added = 0;
  let moved = 0;
  let noRoom = 0;
  for (const workout of toAdd) {
    const busy = { now, timeZone, busy: events.value.events };
    const slot = workoutSlot(workout.date, workoutKind(workout.workoutName), workout.workoutName, settings.workoutTimes[workout.workoutName], busy, taken);
    if (slot === null) {
      noRoom += 1;
      continue;
    }
    const created = await insertEvent(fetcher, token.value, slot, DESCRIPTION);
    if (!created.ok) return { status: created.problem };
    await saveCalendarWorkout(env.DB, { workoutKey: keyOf(workout), date: workout.date, eventId: created.value.id, startUtc: slot.startUtc });
    taken.push(slot);
    if (movedKeys.has(keyOf(workout))) moved += 1;
    else added += 1;
  }
  return { status: "done", added, moved, removed, noRoom };
}

/** One log line per run, so a calendar that stopped updating shows up in the Worker logs. */
export function logCalendarSync(result: CalendarSync): void {
  if (result.status === "done") console.log(`Calendar workouts: ${result.added} added, ${result.moved} moved, ${result.removed} removed, ${result.noRoom} without room`);
  else if (result.status !== "off") console.warn(`Calendar workouts: ${result.status}`);
}
