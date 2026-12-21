import type { DateKey } from "../../core/dates";
import { workSessionSchema, type SessionReview, type WorkKind, type WorkSession } from "../../core/work";
import type { SqlDatabase } from "./sql";

function sessionOf(row: Record<string, unknown>): WorkSession {
  // Parsing again means a bad row fails loudly instead of reaching the screen.
  return workSessionSchema.parse({
    id: row.id,
    kind: row.kind,
    weekStart: row.week_start_date,
    itemId: row.item_id,
    title: row.title,
    plannedSec: row.planned_sec,
    startedAtUtc: row.started_at_utc,
    endedAtUtc: row.ended_at_utc ?? null,
    review: typeof row.review_json === "string" ? (JSON.parse(row.review_json) as unknown) : null,
  });
}

export async function loadWorkSessions(db: SqlDatabase, weekStart: DateKey): Promise<WorkSession[]> {
  const { results } = await db
    .prepare("SELECT * FROM work_sessions WHERE week_start_date = ? ORDER BY started_at_utc, id")
    .bind(weekStart)
    .all();
  return results.map(sessionOf);
}

export async function loadWorkSession(db: SqlDatabase, id: number): Promise<WorkSession | null> {
  const row = await db.prepare("SELECT * FROM work_sessions WHERE id = ?").bind(id).first();
  return row ? sessionOf(row) : null;
}

/** The timer still running, if any. Only one runs at a time. */
export async function loadRunningSession(db: SqlDatabase): Promise<WorkSession | null> {
  const row = await db.prepare("SELECT * FROM work_sessions WHERE ended_at_utc IS NULL LIMIT 1").first();
  return row ? sessionOf(row) : null;
}

export type NewSession = { kind: WorkKind; weekStart: DateKey; itemId: string; title: string; plannedSec: number; startedAtUtc: string };

export async function startWorkSession(db: SqlDatabase, start: NewSession): Promise<WorkSession> {
  const row = await db
    .prepare(
      `INSERT INTO work_sessions (kind, week_start_date, item_id, title, planned_sec, started_at_utc)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .bind(start.kind, start.weekStart, start.itemId, start.title, start.plannedSec, start.startedAtUtc)
    .first();
  if (!row) throw new Error("Starting a work session returned no row");
  return sessionOf(row);
}

export async function endWorkSession(db: SqlDatabase, id: number, endedAtUtc: string): Promise<void> {
  await db.prepare("UPDATE work_sessions SET ended_at_utc = ? WHERE id = ?").bind(endedAtUtc, id).run();
}

export async function saveSessionReview(db: SqlDatabase, id: number, review: SessionReview): Promise<void> {
  await db.prepare("UPDATE work_sessions SET review_json = ? WHERE id = ?").bind(JSON.stringify(review), id).run();
}

export async function deleteWorkSession(db: SqlDatabase, id: number): Promise<void> {
  await db.prepare("DELETE FROM work_sessions WHERE id = ?").bind(id).run();
}

/** Finished deep work sessions in a week, for the scorecard and Home. */
export async function countDeepSessions(db: SqlDatabase, weekStart: DateKey): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM work_sessions WHERE week_start_date = ? AND kind = 'deep' AND ended_at_utc IS NOT NULL")
    .bind(weekStart)
    .first();
  return Number(row?.n ?? 0);
}
