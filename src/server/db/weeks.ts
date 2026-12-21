import type { DateKey } from "../../core/dates";
import { weekPlanSchema, weekReviewSchema, type DayLog, type WeekPlan, type WeekReview } from "../../core/week";
import { booleanOrNull, numberOrNull } from "./checkins";
import type { SqlDatabase } from "./sql";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function json(value: unknown): unknown {
  return JSON.parse(text(value));
}

export async function loadPlan(db: SqlDatabase, weekStart: DateKey): Promise<WeekPlan | null> {
  const row = await db.prepare("SELECT * FROM week_plans WHERE week_start_date = ?").bind(weekStart).first();
  if (!row) return null;
  // Parsing again means a bad row fails loudly instead of reaching the screen.
  return weekPlanSchema.parse({
    weekStart,
    constraintTags: json(row.constraint_tags_json),
    tightDaysNote: text(row.tight_days_note),
    bigRocks: json(row.big_rocks_json),
    ifThenRules: json(row.if_then_rules_json),
    targets: json(row.targets_json),
    hardestDay: row.hardest_day ?? null,
    backupPlan: text(row.backup_plan),
    lockedAtUtc: row.locked_at_utc ?? null,
  });
}

export async function savePlan(db: SqlDatabase, plan: WeekPlan): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO week_plans
       (week_start_date, constraint_tags_json, tight_days_note, big_rocks_json, if_then_rules_json, targets_json, hardest_day,
        backup_plan, locked_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      plan.weekStart,
      JSON.stringify(plan.constraintTags),
      plan.tightDaysNote,
      JSON.stringify(plan.bigRocks),
      JSON.stringify(plan.ifThenRules),
      JSON.stringify(plan.targets),
      plan.hardestDay,
      plan.backupPlan,
      plan.lockedAtUtc,
    )
    .run();
}

/** The latest plan before this week, used to pre-fill targets. */
export async function loadPlanBefore(db: SqlDatabase, weekStart: DateKey): Promise<WeekPlan | null> {
  const row = await db
    .prepare("SELECT week_start_date FROM week_plans WHERE week_start_date < ? ORDER BY week_start_date DESC LIMIT 1")
    .bind(weekStart)
    .first();
  return row ? loadPlan(db, text(row.week_start_date)) : null;
}

export async function loadReview(db: SqlDatabase, weekStart: DateKey): Promise<WeekReview | null> {
  const row = await db.prepare("SELECT * FROM week_reviews WHERE week_start_date = ?").bind(weekStart).first();
  if (!row) return null;
  return weekReviewSchema.parse({
    weekStart,
    energyScore: row.energy_score ?? null,
    trainingScore: row.training_score ?? null,
    focusScore: row.focus_score ?? null,
    stressScore: row.stress_score ?? null,
    painNote: text(row.pain_note),
    diagnosis: text(row.diagnosis_text),
    ruleAudits: json(row.rule_audits_json),
    biggestWin: text(row.biggest_win),
    biggestFriction: text(row.biggest_friction),
    nextWeekUpgrade: text(row.next_week_upgrade),
    misses: json(row.misses_json),
    savedAtUtc: row.saved_at_utc ?? null,
  });
}

export async function saveReview(db: SqlDatabase, review: WeekReview): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO week_reviews
       (week_start_date, energy_score, training_score, focus_score, diagnosis_text, rule_audits_json,
        biggest_win, biggest_friction, next_week_upgrade, misses_json, stress_score, pain_note, saved_at_utc)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      review.weekStart,
      review.energyScore,
      review.trainingScore,
      review.focusScore,
      review.diagnosis,
      JSON.stringify(review.ruleAudits),
      review.biggestWin,
      review.biggestFriction,
      review.nextWeekUpgrade,
      JSON.stringify(review.misses),
      review.stressScore,
      review.painNote,
      review.savedAtUtc,
    )
    .run();
}

export async function loadDayLogs(db: SqlDatabase, from: DateKey, to: DateKey): Promise<DayLog[]> {
  const { results } = await db
    .prepare(
      `SELECT date, morning_protocol_done, fuel_target_hit, deep_work_blocks, bodyweight_kg, hrv_ms
       FROM daily_logs WHERE date BETWEEN ? AND ?`,
    )
    .bind(from, to)
    .all();
  return results.map((row) => ({
    date: text(row.date),
    morningProtocolDone: booleanOrNull(row.morning_protocol_done),
    fuelTargetHit: booleanOrNull(row.fuel_target_hit),
    deepWorkBlocks: numberOrNull(row.deep_work_blocks),
    bodyweightKg: numberOrNull(row.bodyweight_kg),
    hrvMs: numberOrNull(row.hrv_ms),
  }));
}

/** Average nightly sleep over the days that have a reading, and how many nights that is. */
export async function loadSleep(db: SqlDatabase, from: DateKey, to: DateKey): Promise<{ avgHours: number | null; nights: number }> {
  const row = await db
    .prepare("SELECT AVG(sleep_duration_sec) AS avg_sec, COUNT(sleep_duration_sec) AS nights FROM daily_logs WHERE date BETWEEN ? AND ?")
    .bind(from, to)
    .first();
  const avgSec = numberOrNull(row?.avg_sec);
  return { avgHours: avgSec === null ? null : Math.round((avgSec / 3600) * 10) / 10, nights: Number(row?.nights ?? 0) };
}
