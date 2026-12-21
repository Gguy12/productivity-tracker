import { z } from "zod";
import { addDays, type DateKey } from "./dates";

// Thresholds: the PRD's ±7% HRV band, and a 5 bpm resting HR rise, a common sign of incomplete recovery.
const HRV_DROP_PCT = 7;
const RESTING_HR_RISE_BPM = 5;
const LOW_FEEL = 2;
const MIN_READINGS_7D = 3;
const MIN_READINGS_30D = 10;

export type DailyRecovery = {
  date: DateKey;
  hrvMs: number | null;
  restingHrBpm: number | null;
};

export const recoveryBaselineSchema = z.object({
  hrv7dMs: z.number().positive().nullable(),
  hrvBaselineMs: z.number().positive().nullable(),
  restingHrBpm: z.number().positive().nullable(),
  restingHrBaselineBpm: z.number().positive().nullable(),
});
export type RecoveryBaseline = z.infer<typeof recoveryBaselineSchema>;

export type ReadinessStatus = "push" | "auto-regulate" | "rest";
export type Readiness = { status: ReadinessStatus; reasons: string[] };

function meanOrNull(values: number[], minCount: number): number | null {
  if (values.length < minCount) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function readingsBetween(
  history: DailyRecovery[],
  from: DateKey,
  to: DateKey,
  pick: (day: DailyRecovery) => number | null,
) {
  return history
    .filter((day) => day.date >= from && day.date <= to)
    .map(pick)
    .filter((value): value is number => value !== null);
}

/** 7-day HRV, today's resting HR, and their 30-day baselines. Too few readings leave a number missing. */
export function recoveryBaselineFor(
  history: DailyRecovery[],
  today: DateKey,
): RecoveryBaseline {
  const weekStart = addDays(today, -6);
  const monthStart = addDays(today, -29);
  return {
    hrv7dMs: meanOrNull(
      readingsBetween(history, weekStart, today, (day) => day.hrvMs),
      MIN_READINGS_7D,
    ),
    hrvBaselineMs: meanOrNull(
      readingsBetween(history, monthStart, today, (day) => day.hrvMs),
      MIN_READINGS_30D,
    ),
    restingHrBpm:
      history.find((day) => day.date === today)?.restingHrBpm ?? null,
    restingHrBaselineBpm: meanOrNull(
      readingsBetween(history, monthStart, today, (day) => day.restingHrBpm),
      MIN_READINGS_30D,
    ),
  };
}

/** Change from baseline in percent, to one decimal, so float noise can't cross the threshold. */
export function percentChange(value: number, baseline: number): number {
  return Math.round((value / baseline - 1) * 1000) / 10;
}

function dataNotes(
  hrvNormal: boolean,
  restingHrNormal: boolean,
  hrvKnown: boolean,
  restingHrKnown: boolean,
): string[] {
  if (!hrvKnown && !restingHrKnown)
    return ["HRV and resting HR are missing, so this is based on feel only"];
  const notes: string[] = [];
  if (hrvNormal && restingHrNormal)
    notes.push("HRV and resting HR are in your normal range");
  else if (hrvNormal) notes.push("HRV is in your normal range");
  else if (restingHrNormal) notes.push("Resting HR is in your normal range");
  if (!hrvKnown) notes.push("HRV is missing");
  if (!restingHrKnown) notes.push("Resting HR is missing");
  return notes;
}

/** Push, auto-regulate or rest, from how the owner feels (1 to 5) and their recovery numbers. */
export function readinessFor(
  feel: number,
  recovery: RecoveryBaseline,
): Readiness {
  const reasons = [`You feel ${feel} of 5`];
  const feelsLow = feel <= LOW_FEEL;

  const { hrv7dMs, hrvBaselineMs, restingHrBpm, restingHrBaselineBpm } =
    recovery;
  const hrvKnown = hrv7dMs !== null && hrvBaselineMs !== null;
  const restingHrKnown = restingHrBpm !== null && restingHrBaselineBpm !== null;

  const hrvLow =
    hrvKnown && percentChange(hrv7dMs, hrvBaselineMs) < -HRV_DROP_PCT;
  if (hrvLow) {
    const dropPct = Math.round(-percentChange(hrv7dMs, hrvBaselineMs));
    reasons.push(
      `7-day HRV ${Math.round(hrv7dMs)} ms is ${dropPct}% under your 30-day ${Math.round(hrvBaselineMs)} ms`,
    );
  }
  const restingHrHigh =
    restingHrKnown &&
    restingHrBpm - restingHrBaselineBpm >= RESTING_HR_RISE_BPM;
  if (restingHrHigh) {
    const riseBpm = Math.round(restingHrBpm - restingHrBaselineBpm);
    reasons.push(
      `Resting HR ${restingHrBpm} bpm is ${riseBpm} over your 30-day ${Math.round(restingHrBaselineBpm)} bpm`,
    );
  }

  reasons.push(
    ...dataNotes(
      hrvKnown && !hrvLow,
      restingHrKnown && !restingHrHigh,
      hrvKnown,
      restingHrKnown,
    ),
  );

  const warnings = [feelsLow, hrvLow, restingHrHigh].filter(Boolean).length;
  const status: ReadinessStatus =
    warnings >= 2 ? "rest" : warnings === 1 ? "auto-regulate" : "push";
  return { status, reasons };
}
