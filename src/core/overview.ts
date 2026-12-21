import { addDays, mondayOf, type DateKey } from "./dates";
import {
  efficiencyTrend,
  hrvRecovery,
  type CardioSession,
  type RecoveryPoint,
} from "./heart";
import {
  e1rmHistory,
  median,
  topExercises,
  type LiftSet,
  type MuscleGroup,
} from "./lifts";
import { percentChange } from "./readiness";
import type { DayLog, WeekPlan } from "./week";

export const SPARK_DAYS = 14;
export const MAP_WEEKS = 12;
const WEIGHT_WINDOW_DAYS = 7;
const MIN_WEIGHINS = 3;
const STRENGTH_WINDOW_DAYS = 28;
const ANCHOR_COUNT = 3;
const HARD_RPE = 7;
// Hard leg sets in a day that count as "heavy legs" for the interference check.
const HEAVY_LEG_SETS = 6;
const LEG_GROUPS: readonly MuscleGroup[] = ["quads", "hamstrings"];

/** A lagging result, the leading habit that drives it, and 14 days of the result. Missing data stays null. */
export type LeadLag = {
  /** target is set only where the week plan gives one. */
  lag: { value: number | null; change: number | null; target: number | null };
  lead: { done: number; target: number | null };
  spark: (number | null)[];
};

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** The `count` days ending on `today`, oldest first. */
export function lastDays(today: DateKey, count: number): DateKey[] {
  return Array.from({ length: count }, (_, i) => addDays(today, i - count + 1));
}

/** Days from Monday of this week up to today. */
function thisWeek(today: DateKey): DateKey[] {
  const monday = mondayOf(today);
  const days: DateKey[] = [];
  for (let day = monday; day <= today; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Median body weight of the 7 days up to `date`; missing with fewer than 3 weigh-ins, so one odd reading can't move it. */
export function rollingMedianWeightKg(
  days: DayLog[],
  date: DateKey,
): number | null {
  const from = addDays(date, -(WEIGHT_WINDOW_DAYS - 1));
  const weights = days
    .filter((d) => d.date >= from && d.date <= date && d.bodyweightKg !== null)
    .map((d) => d.bodyweightKg ?? 0);
  return weights.length < MIN_WEIGHINS ? null : median(weights);
}

/** Lean bulk: the 7-day median weight and its 14-day change; lead is days on the calorie target this week. */
export function leanBulk(days: DayLog[], today: DateKey): LeadLag {
  const now = rollingMedianWeightKg(days, today);
  const before = rollingMedianWeightKg(days, addDays(today, -SPARK_DAYS));
  const week = new Set(thisWeek(today));
  return {
    lag: {
      value: now,
      change: now === null || before === null ? null : round(now - before, 1),
      target: null,
    },
    lead: {
      done: days.filter((d) => week.has(d.date) && d.fuelTargetHit === true)
        .length,
      target: week.size,
    },
    spark: lastDays(today, SPARK_DAYS).map((date) =>
      rollingMedianWeightKg(days, date),
    ),
  };
}

function e1rmAsOf(
  history: { date: DateKey; e1rmKg: number }[],
  date: DateKey,
): number | null {
  return history.filter((p) => p.date <= date).at(-1)?.e1rmKg ?? null;
}

function liftingDays(sets: LiftSet[], days: Set<DateKey>): number {
  return new Set(
    sets
      .filter((s) => s.setType === "WORKING" && days.has(s.date))
      .map((s) => s.date),
  ).size;
}

/** Strength: average 4-week change in estimated 1RM of the 3 most-trained lifts; lead is lifting sessions this week. */
export function strengthVelocity(
  sets: LiftSet[],
  today: DateKey,
  plan: WeekPlan | null,
): LeadLag {
  const anchors = topExercises(sets, ANCHOR_COUNT).map((name) =>
    e1rmHistory(sets, name),
  );
  const changeAsOf = (date: DateKey): number | null => {
    const changes = anchors.flatMap((history) => {
      const now = e1rmAsOf(history, date);
      const before = e1rmAsOf(history, addDays(date, -STRENGTH_WINDOW_DAYS));
      return now === null || before === null
        ? []
        : [percentChange(now, before)];
    });
    return changes.length === 0
      ? null
      : round(changes.reduce((sum, c) => sum + c, 0) / changes.length, 1);
  };
  const value = changeAsOf(today);
  return {
    lag: { value, change: null, target: null },
    lead: {
      done: liftingDays(sets, new Set(thisWeek(today))),
      target: plan?.targets.liftingSessions ?? null,
    },
    spark: lastDays(today, SPARK_DAYS).map(changeAsOf),
  };
}

function zone2Minutes(sessions: CardioSession[], days: Set<DateKey>): number {
  return Math.round(
    sessions
      .filter((s) => days.has(s.date))
      .reduce((sum, s) => sum + (s.zone12Sec ?? 0), 0) / 60,
  );
}

/** Aerobic engine: the 4-week efficiency average and its change over 4 weeks; lead is Zone 2 minutes this week against the 4 weeks before. */
export function aerobicEngine(
  sessions: CardioSession[],
  today: DateKey,
): LeadLag {
  const trend = efficiencyTrend(sessions);
  const trendAsOf = (date: DateKey) =>
    trend.filter((p) => p.date <= date).at(-1)?.trend ?? null;
  const now = trendAsOf(today);
  const before = trendAsOf(addDays(today, -STRENGTH_WINDOW_DAYS));
  const monday = mondayOf(today);
  const previousWeeks = [1, 2, 3, 4].map((w) =>
    zone2Minutes(
      sessions,
      new Set(lastDays(addDays(monday, -7 * (w - 1) - 1), 7)),
    ),
  );
  return {
    lag: {
      value: now,
      change: now === null || before === null ? null : round(now - before, 2),
      target: null,
    },
    lead: {
      done: zone2Minutes(sessions, new Set(thisWeek(today))),
      target:
        Math.round(
          previousWeeks.reduce((a, b) => a + b, 0) / previousWeeks.length,
        ) || null,
    },
    spark: lastDays(today, SPARK_DAYS).map(trendAsOf),
  };
}

/** Deep work: blocks done this week against the week's target; lead is big rocks done. */
export function deepWork(
  days: DayLog[],
  today: DateKey,
  plan: WeekPlan | null,
): LeadLag {
  const blocksOn = (date: DateKey) =>
    days.find((d) => d.date === date)?.deepWorkBlocks ?? null;
  const week = thisWeek(today);
  const logged = week.map(blocksOn).filter((b): b is number => b !== null);
  return {
    lag: {
      value: logged.length === 0 ? null : logged.reduce((a, b) => a + b, 0),
      change: null,
      target: plan?.targets.deepWorkBlocks ?? null,
    },
    lead: {
      done: plan?.bigRocks.filter((r) => r.done).length ?? 0,
      target: plan ? plan.bigRocks.length : null,
    },
    spark: lastDays(today, SPARK_DAYS).map(blocksOn),
  };
}

export type LoadDay = {
  date: DateKey;
  hardSets: number;
  cardioMin: number;
  runAfterHeavyLegs: boolean;
};
export type HybridLoad = { days: LoadDay[]; hrv: RecoveryPoint[] };

/**
 * 14 days of hard sets (RPE 7+) and cardio minutes, with the HRV band. A run the day after heavy legs is marked:
 * sets carry only a date, so "the next day" stands in for "12 to 24 hours later".
 */
export function hybridLoad(
  sets: LiftSet[],
  sessions: CardioSession[],
  groupOf: Partial<Record<string, MuscleGroup>>,
  days: DayLog[],
  today: DateKey,
): HybridLoad {
  const hard = sets.filter(
    (s) => s.setType === "WORKING" && s.rpe !== null && s.rpe >= HARD_RPE,
  );
  const heavyLegs = (date: DateKey) =>
    hard.filter(
      (s) =>
        s.date === date &&
        LEG_GROUPS.some((g) => groupOf[s.exerciseName] === g),
    ).length >= HEAVY_LEG_SETS;
  const recovery = days.map((d) => ({
    date: d.date,
    hrvMs: d.hrvMs,
    restingHrBpm: null,
  }));
  return {
    days: lastDays(today, SPARK_DAYS).map((date) => ({
      date,
      hardSets: hard.filter((s) => s.date === date).length,
      cardioMin: Math.round(
        sessions
          .filter((s) => s.date === date)
          .reduce((sum, s) => sum + s.durationSec, 0) / 60,
      ),
      runAfterHeavyLegs:
        heavyLegs(addDays(date, -1)) &&
        sessions.some((s) => s.date === date && s.sport === "RUN"),
    })),
    hrv: hrvRecovery(recovery, today, SPARK_DAYS),
  };
}

export const HABITS = [
  "lifts",
  "cardio",
  "morning",
  "calories",
  "deepWork",
] as const;
export type Habit = (typeof HABITS)[number];
/** true done, false logged as not done, null nothing logged. */
export type HabitDay = { date: DateKey; done: boolean | null };
export type HabitWeek = {
  weekStart: DateKey;
  days: HabitDay[];
  doneCount: number;
};

function habitOn(
  habit: Habit,
  date: DateKey,
  sets: LiftSet[],
  sessions: CardioSession[],
  log: DayLog | undefined,
): boolean | null {
  switch (habit) {
    case "lifts":
      return sets.some((s) => s.date === date && s.setType === "WORKING")
        ? true
        : null;
    case "cardio":
      return sessions.some((s) => s.date === date) ? true : null;
    case "morning":
      return log?.morningProtocolDone ?? null;
    case "calories":
      return log?.fuelTargetHit ?? null;
    case "deepWork":
      return log?.deepWorkBlocks === null || log?.deepWorkBlocks === undefined
        ? null
        : log.deepWorkBlocks > 0;
  }
}

/** 12 Monday weeks of one habit, oldest first. Days after today are left out. A week counts done days, never streaks. */
export function consistency(
  habit: Habit,
  sets: LiftSet[],
  sessions: CardioSession[],
  days: DayLog[],
  today: DateKey,
): HabitWeek[] {
  const firstMonday = addDays(mondayOf(today), -7 * (MAP_WEEKS - 1));
  return Array.from({ length: MAP_WEEKS }, (_, w) => {
    const weekStart = addDays(firstMonday, 7 * w);
    const weekDays = lastDays(addDays(weekStart, 6), 7)
      .filter((date) => date <= today)
      .map((date) => ({
        date,
        done: habitOn(
          habit,
          date,
          sets,
          sessions,
          days.find((d) => d.date === date),
        ),
      }));
    return {
      weekStart,
      days: weekDays,
      doneCount: weekDays.filter((d) => d.done === true).length,
    };
  });
}
