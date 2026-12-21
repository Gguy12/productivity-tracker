import { EMPTY_CHECK_IN, type CheckIn, type CheckInPatch } from "../../core/checkin";
import type { DateKey } from "../../core/dates";
import type { DailyRecovery } from "../../core/readiness";
import type { DayReading } from "../../core/signals";
import type { SqlDatabase, SqlValue } from "./sql";

// Check-in fields and their daily_logs columns. Booleans are stored as 0 or 1.
const COLUMNS = {
  feel: "subjective_feel",
  morningProtocolDone: "morning_protocol_done",
  fuelTargetHit: "fuel_target_hit",
  deepWorkBlocks: "deep_work_blocks",
  bodyweightKg: "bodyweight_kg",
} as const satisfies Record<keyof CheckIn, string>;

const FIELDS = Object.keys(COLUMNS) as (keyof CheckIn)[];

function toSql(value: CheckIn[keyof CheckIn]): SqlValue {
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

export function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

export function booleanOrNull(value: unknown): boolean | null {
  return typeof value === "number" ? value === 1 : null;
}

function rowToCheckIn(row: Record<string, unknown>): CheckIn {
  return {
    feel: numberOrNull(row[COLUMNS.feel]),
    morningProtocolDone: booleanOrNull(row[COLUMNS.morningProtocolDone]),
    fuelTargetHit: booleanOrNull(row[COLUMNS.fuelTargetHit]),
    deepWorkBlocks: numberOrNull(row[COLUMNS.deepWorkBlocks]),
    bodyweightKg: numberOrNull(row[COLUMNS.bodyweightKg]),
  };
}

export async function loadCheckIn(db: SqlDatabase, date: DateKey): Promise<CheckIn> {
  const row = await db.prepare("SELECT * FROM daily_logs WHERE date = ?").bind(date).first();
  return row ? rowToCheckIn(row) : EMPTY_CHECK_IN;
}

/** Writes only the fields in the patch, so synced data on the same day is kept. */
export async function saveCheckIn(db: SqlDatabase, date: DateKey, patch: CheckInPatch, now: Date): Promise<CheckIn> {
  const fields = FIELDS.filter((field) => patch[field] !== undefined);
  const columns = fields.map((field) => COLUMNS[field]);
  const values = fields.map((field) => toSql(patch[field] ?? null));
  const updates = [...columns, "updated_at_utc"].map((column) => `${column} = excluded.${column}`).join(", ");
  const placeholders = ["?", ...columns.map(() => "?"), "?"].join(", ");
  await db
    .prepare(
      `INSERT INTO daily_logs (date, ${[...columns, "updated_at_utc"].join(", ")}) VALUES (${placeholders})
       ON CONFLICT (date) DO UPDATE SET ${updates}`,
    )
    .bind(date, ...values, now.toISOString())
    .run();
  return loadCheckIn(db, date);
}

export async function loadRecoveryHistory(db: SqlDatabase, from: DateKey, to: DateKey): Promise<DailyRecovery[]> {
  const { results } = await db
    .prepare("SELECT date, hrv_ms, resting_hr_bpm FROM daily_logs WHERE date BETWEEN ? AND ?")
    .bind(from, to)
    .all();
  return results.map((row) => ({
    date: String(row.date),
    hrvMs: numberOrNull(row.hrv_ms),
    restingHrBpm: numberOrNull(row.resting_hr_bpm),
  }));
}

/** Body weight and the two recovery readings for each logged day, for the trend signals. */
export async function loadDayReadings(db: SqlDatabase, from: DateKey, to: DateKey): Promise<DayReading[]> {
  const { results } = await db
    .prepare("SELECT date, bodyweight_kg, hrv_ms, resting_hr_bpm FROM daily_logs WHERE date BETWEEN ? AND ? ORDER BY date")
    .bind(from, to)
    .all();
  return results.map((row) => ({
    date: String(row.date),
    bodyweightKg: numberOrNull(row.bodyweight_kg),
    hrvMs: numberOrNull(row.hrv_ms),
    restingHrBpm: numberOrNull(row.resting_hr_bpm),
  }));
}
