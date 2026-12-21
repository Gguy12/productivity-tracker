import type { DateKey } from "../../core/dates";
import { cardioSessionSchema, type CardioSession } from "../../core/heart";
import type { RecoveryDay, SyncedSession } from "../garmin/garmin-payload";
import { numberOrNull } from "./checkins";
import type { SqlDatabase, SqlStatement } from "./sql";

const SOURCE_GARMIN = "garmin";
// D1 runs a batch as one transaction; smaller batches keep each request short.
const BATCH_SIZE = 50;

const RECOVERY_COLUMNS = {
  hrvMs: "hrv_ms",
  restingHrBpm: "resting_hr_bpm",
  sleepDurationSec: "sleep_duration_sec",
} as const;

async function inBatches<T>(
  db: SqlDatabase,
  items: T[],
  bind: (item: T) => SqlStatement,
) {
  for (let start = 0; start < items.length; start += BATCH_SIZE)
    await db.batch(items.slice(start, start + BATCH_SIZE).map(bind));
}

/** Writes only the readings Garmin sent for each day, so the owner's check-in on the same day is kept. */
export async function upsertRecoveryDays(
  db: SqlDatabase,
  days: RecoveryDay[],
  now: Date,
): Promise<void> {
  for (const [field, column] of Object.entries(RECOVERY_COLUMNS) as [
    keyof typeof RECOVERY_COLUMNS,
    string,
  ][]) {
    const statement = db.prepare(
      `INSERT INTO daily_logs (date, ${column}, updated_at_utc) VALUES (?, ?, ?)
       ON CONFLICT (date) DO UPDATE SET ${column} = excluded.${column}, updated_at_utc = excluded.updated_at_utc`,
    );
    const withField = days.filter((day) => day[field] !== undefined);
    await inBatches(db, withField, (day) =>
      statement.bind(day.date, day[field] ?? null, now.toISOString()),
    );
  }
}

/** Adds or replaces sessions by activity id, so one activity is stored once however often it is synced. */
export async function upsertCardioSessions(
  db: SqlDatabase,
  sessions: SyncedSession[],
): Promise<void> {
  const statement = db.prepare(
    `INSERT INTO cardio_sessions (activity_id, date, started_at_utc, sport, duration_sec, distance_m, avg_hr_bpm,
       zone_1_2_sec, zone_3_sec, zone_4_5_sec, efficiency_factor, aerobic_decoupling_pct, tags_json, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (activity_id) DO UPDATE SET
       date = excluded.date, started_at_utc = excluded.started_at_utc, sport = excluded.sport, duration_sec = excluded.duration_sec,
       distance_m = excluded.distance_m, avg_hr_bpm = excluded.avg_hr_bpm, zone_1_2_sec = excluded.zone_1_2_sec,
       zone_3_sec = excluded.zone_3_sec, zone_4_5_sec = excluded.zone_4_5_sec, efficiency_factor = excluded.efficiency_factor,
       aerobic_decoupling_pct = excluded.aerobic_decoupling_pct, tags_json = excluded.tags_json, source = excluded.source`,
  );
  await inBatches(db, sessions, (s) =>
    statement.bind(
      s.activityId,
      s.date,
      s.startedAtUtc,
      s.sport,
      s.durationSec,
      s.distanceM,
      s.avgHrBpm,
      s.zone12Sec,
      s.zone3Sec,
      s.zone45Sec,
      s.efficiencyFactor,
      s.decouplingPct,
      JSON.stringify(s.tags),
      SOURCE_GARMIN,
    ),
  );
}

export async function loadCardioSessions(
  db: SqlDatabase,
): Promise<CardioSession[]> {
  const { results } = await db
    .prepare("SELECT * FROM cardio_sessions ORDER BY started_at_utc")
    .all();
  return results.map((row) =>
    cardioSessionSchema.parse({
      activityId: row.activity_id,
      date: row.date,
      sport: row.sport,
      durationSec: row.duration_sec,
      distanceM: numberOrNull(row.distance_m),
      avgHrBpm: numberOrNull(row.avg_hr_bpm),
      zone12Sec: numberOrNull(row.zone_1_2_sec),
      zone3Sec: numberOrNull(row.zone_3_sec),
      zone45Sec: numberOrNull(row.zone_4_5_sec),
      efficiencyFactor: numberOrNull(row.efficiency_factor),
      decouplingPct: numberOrNull(row.aerobic_decoupling_pct),
      tags: JSON.parse(String(row.tags_json)) as unknown,
    }),
  );
}

export async function loadLiftDates(
  db: SqlDatabase,
  since: DateKey,
): Promise<DateKey[]> {
  const { results } = await db
    .prepare(
      "SELECT DISTINCT date FROM lift_sets WHERE date >= ? ORDER BY date",
    )
    .bind(since)
    .all();
  return results.map((row) => String(row.date));
}

export async function recordSync(
  db: SqlDatabase,
  source: string,
  now: Date,
): Promise<void> {
  await db
    .prepare(
      "INSERT OR REPLACE INTO sync_runs (source, synced_at_utc) VALUES (?, ?)",
    )
    .bind(source, now.toISOString())
    .run();
}

export async function lastSyncedAt(
  db: SqlDatabase,
  source: string,
): Promise<string | null> {
  const row = await db
    .prepare("SELECT synced_at_utc FROM sync_runs WHERE source = ?")
    .bind(source)
    .first();
  return row ? String(row.synced_at_utc) : null;
}
