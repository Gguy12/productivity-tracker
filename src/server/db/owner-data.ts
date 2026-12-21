import type { SqlDatabase } from "./sql";

// Every table that holds the owner's data. Export and delete both use this list, so neither can miss one.
export const OWNER_DATA_TABLES = [
  "daily_logs",
  "lift_sets",
  "cardio_sessions",
  "week_plans",
  "week_reviews",
  "exercise_muscle_groups",
  "muscle_targets",
  "sync_runs",
  "lift_sessions",
  "lift_targets",
  "scheduled_workouts",
  "workout_goals",
  "reminder_settings",
  "reminders_sent",
  "schedule_settings",
  "work_sessions",
  "calendar_workout_events",
  "workout_templates",
] as const;

export type OwnerDataExport = {
  exportedAtUtc: string;
  tables: Record<(typeof OWNER_DATA_TABLES)[number], Record<string, unknown>[]>;
};

export async function exportOwnerData(db: SqlDatabase, now: Date): Promise<OwnerDataExport> {
  const results = await Promise.all(
    OWNER_DATA_TABLES.map(async (table) => (await db.prepare(`SELECT * FROM ${table}`).all()).results),
  );
  const tables = Object.fromEntries(OWNER_DATA_TABLES.map((table, i) => [table, results[i] ?? []]));
  return { exportedAtUtc: now.toISOString(), tables: tables as OwnerDataExport["tables"] };
}

// Credentials are deleted with everything else but never exported, so an export file holds no key to the owner's accounts.
const CREDENTIAL_TABLES = ["calendar_link", "lifttrack_link", "push_subscriptions"] as const;

export async function deleteOwnerData(db: SqlDatabase): Promise<void> {
  await db.batch([...OWNER_DATA_TABLES, ...CREDENTIAL_TABLES].map((table) => db.prepare(`DELETE FROM ${table}`)));
}
