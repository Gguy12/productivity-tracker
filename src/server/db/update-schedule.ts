import { DEFAULT_SCHEDULE, scheduleSchema, type Schedule } from "../../core/schedule";
import type { SqlDatabase } from "./sql";

export async function loadUpdateSchedule(db: SqlDatabase): Promise<Schedule> {
  const row = await db.prepare("SELECT schedule_json FROM schedule_settings WHERE id = 1").first();
  if (!row) return DEFAULT_SCHEDULE;
  // A saved schedule that no longer fits (say, after a change to the choices offered) falls back to the defaults.
  const saved = scheduleSchema.safeParse(JSON.parse(String(row.schedule_json)));
  return saved.success ? saved.data : DEFAULT_SCHEDULE;
}

export async function saveUpdateSchedule(db: SqlDatabase, schedule: Schedule): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO schedule_settings (id, schedule_json) VALUES (1, ?)").bind(JSON.stringify(schedule)).run();
}
