import type { DateKey } from "../../core/dates";
import { z } from "zod";
import { plannedExerciseSchema, type PlannedExercise } from "../../core/week-board";
import type { LiftSession, LiftTarget, ScheduledWorkout } from "../lifttrack/lifttrack-payload";
import type { SqlDatabase } from "./sql";

export type LiftTrackLink = { clientId: string; refreshTokenSealed: string; linkedAtUtc: string };

export async function saveLiftTrackLink(db: SqlDatabase, clientId: string, refreshTokenSealed: string, now: Date): Promise<void> {
  await db
    .prepare("INSERT OR REPLACE INTO lifttrack_link (id, client_id, refresh_token_sealed, linked_at_utc) VALUES (1, ?, ?, ?)")
    .bind(clientId, refreshTokenSealed, now.toISOString())
    .run();
}

export async function loadLiftTrackLink(db: SqlDatabase): Promise<LiftTrackLink | null> {
  const row = await db.prepare("SELECT client_id, refresh_token_sealed, linked_at_utc FROM lifttrack_link WHERE id = 1").first();
  return row ? { clientId: String(row.client_id), refreshTokenSealed: String(row.refresh_token_sealed), linkedAtUtc: String(row.linked_at_utc) } : null;
}

export async function updateLiftTrackRefreshToken(db: SqlDatabase, refreshTokenSealed: string): Promise<void> {
  await db.prepare("UPDATE lifttrack_link SET refresh_token_sealed = ? WHERE id = 1").bind(refreshTokenSealed).run();
}

export async function deleteLiftTrackLink(db: SqlDatabase): Promise<void> {
  await db.prepare("DELETE FROM lifttrack_link").run();
}

export async function knownSessionIds(db: SqlDatabase): Promise<Set<string>> {
  const { results } = await db.prepare("SELECT activity_id FROM lift_sessions").all();
  return new Set(results.map((row) => String(row.activity_id)));
}

export async function saveSession(db: SqlDatabase, session: LiftSession, date: DateKey, targets: LiftTarget[]): Promise<void> {
  const target = db.prepare(
    `INSERT OR REPLACE INTO lift_targets (date, workout_name, exercise_name, set_number, weight_kg, reps) VALUES (?, ?, ?, ?, ?, ?)`,
  );
  await db.batch([
    db
      .prepare("INSERT OR REPLACE INTO lift_sessions (activity_id, date, workout_name, started_at_utc, duration_min) VALUES (?, ?, ?, ?, ?)")
      .bind(session.activityId, date, session.workoutName, session.startedAtUtc, session.durationMin),
    ...targets.map((t) => target.bind(t.date, t.workoutName, t.exerciseName, t.setNumber, t.weightKg, t.reps)),
  ]);
}

/** Replaces what is planned from `today` on. Earlier days keep what was last seen, which is how misses are found. */
export async function saveSchedule(db: SqlDatabase, today: DateKey, workouts: ScheduledWorkout[]): Promise<void> {
  const insert = db.prepare("INSERT OR IGNORE INTO scheduled_workouts (date, workout_name) VALUES (?, ?)");
  await db.batch([
    db.prepare("DELETE FROM scheduled_workouts WHERE date >= ?").bind(today),
    ...workouts.filter((w) => w.date >= today).map((w) => insert.bind(w.date, w.workoutName)),
  ]);
}

export async function saveWorkoutGoal(db: SqlDatabase, weekStart: DateKey, goal: number): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO workout_goals (week_start, goal) VALUES (?, ?)").bind(weekStart, goal).run();
}

export async function loadSchedule(db: SqlDatabase, from: DateKey): Promise<{ date: DateKey; workoutName: string }[]> {
  const { results } = await db.prepare("SELECT date, workout_name FROM scheduled_workouts WHERE date >= ? ORDER BY date").bind(from).all();
  return results.map((row) => ({ date: String(row.date), workoutName: String(row.workout_name) }));
}

export async function loadWorkoutGoals(db: SqlDatabase, from: DateKey): Promise<{ weekStart: DateKey; goal: number }[]> {
  const { results } = await db.prepare("SELECT week_start, goal FROM workout_goals WHERE week_start >= ? ORDER BY week_start").bind(from).all();
  return results.map((row) => ({ weekStart: String(row.week_start), goal: Number(row.goal) }));
}

const templateRowSchema = z.array(plannedExerciseSchema);

export async function saveWorkoutTemplate(db: SqlDatabase, workoutName: string, exercises: PlannedExercise[]): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO workout_templates (workout_name, exercises_json) VALUES (?, ?)").bind(workoutName, JSON.stringify(exercises)).run();
}

/** Planned exercises by workout name. */
export async function loadWorkoutTemplates(db: SqlDatabase): Promise<Map<string, PlannedExercise[]>> {
  const { results } = await db.prepare("SELECT workout_name, exercises_json FROM workout_templates").all();
  return new Map(results.map((row) => [String(row.workout_name), templateRowSchema.parse(JSON.parse(String(row.exercises_json)) as unknown)]));
}
