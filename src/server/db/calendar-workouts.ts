import type { DateKey } from "../../core/dates";
import type { SqlDatabase } from "./sql";

/** startUtc is null for events added before start times were kept. */
export type CalendarWorkout = { workoutKey: string; date: DateKey; eventId: string; startUtc: string | null };

export async function loadCalendarWorkouts(db: SqlDatabase, from: DateKey): Promise<CalendarWorkout[]> {
  const { results } = await db.prepare("SELECT workout_key, date, event_id, start_utc FROM calendar_workout_events WHERE date >= ?").bind(from).all();
  return results.map((row) => ({
    workoutKey: String(row.workout_key),
    date: String(row.date),
    eventId: String(row.event_id),
    startUtc: typeof row.start_utc === "string" ? row.start_utc : null,
  }));
}

export async function saveCalendarWorkout(db: SqlDatabase, workout: CalendarWorkout): Promise<void> {
  await db
    .prepare("INSERT OR REPLACE INTO calendar_workout_events (workout_key, date, event_id, start_utc) VALUES (?, ?, ?, ?)")
    .bind(workout.workoutKey, workout.date, workout.eventId, workout.startUtc)
    .run();
}

export async function deleteCalendarWorkout(db: SqlDatabase, workoutKey: string): Promise<void> {
  await db.prepare("DELETE FROM calendar_workout_events WHERE workout_key = ?").bind(workoutKey).run();
}
