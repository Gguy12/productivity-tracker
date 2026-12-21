import { z } from "zod";
import { addDays, isoWeekOf, mondayOf, weekdayOf, WEEKDAYS, type DateKey } from "./dates";
import { percentChange } from "./readiness";

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const shortText = z.string().max(200);

export const CONSTRAINT_TAGS = ["normal", "heavy-work", "travel-or-duty", "late-nights", "deload"] as const;
export const ROCK_AREAS = ["work", "training", "personal"] as const;
export const RULE_VERDICTS = ["keep", "tweak", "drop"] as const;
export const MAX_RULES = 2;
// Why a planned workout didn't happen. Kept short so a pattern shows up over weeks.
export const MISS_REASONS = ["work", "tired", "sore-or-sick", "travel", "schedule", "motivation", "other"] as const;
export type MissReason = (typeof MISS_REASONS)[number];

const bigRockSchema = z.object({
  area: z.enum(ROCK_AREAS),
  text: z.string().max(120),
  done: z.boolean(),
});
const ifThenRuleSchema = z.object({
  obstacle: shortText,
  ifCue: shortText,
  thenAction: shortText,
});

export const weekTargetsSchema = z.object({
  liftingSessions: z.number().int().min(0).max(14),
  cardioSessions: z.number().int().min(0).max(14),
  dailyKcal: z.number().int().min(1000).max(8000).nullable(),
  deepWorkBlocks: z.number().int().min(0).max(50),
});

export const weekPlanSchema = z.object({
  weekStart: dateKeySchema,
  constraintTags: z.array(z.enum(CONSTRAINT_TAGS)).max(CONSTRAINT_TAGS.length),
  tightDaysNote: shortText,
  // One rock per area, in ROCK_AREAS order: never more than 3.
  bigRocks: z.tuple([bigRockSchema, bigRockSchema, bigRockSchema]),
  ifThenRules: z.array(ifThenRuleSchema).max(MAX_RULES),
  targets: weekTargetsSchema,
  // The day most likely to go wrong, and the shorter workout to do if it does. Plans saved before these existed get the defaults.
  hardestDay: z.enum(WEEKDAYS).nullable().default(null),
  backupPlan: shortText.default(""),
  lockedAtUtc: z.iso.datetime().nullable(),
});

export const missSchema = z.object({
  date: dateKeySchema,
  workoutName: z.string().max(120),
  reason: z.enum(MISS_REASONS).nullable(),
  note: shortText,
});
export type Miss = z.infer<typeof missSchema>;

export const weekReviewSchema = z.object({
  weekStart: dateKeySchema,
  energyScore: z.number().int().min(1).max(5).nullable(),
  trainingScore: z.number().int().min(1).max(5).nullable(),
  focusScore: z.number().int().min(1).max(5).nullable(),
  // Stress outside training, 1 low to 5 high. Older reviews have none.
  stressScore: z.number().int().min(1).max(5).nullable().default(null),
  // Pain or niggles to watch, so a recurring one is seen before it stops training.
  painNote: shortText.default(""),
  diagnosis: z.string().max(600),
  // One verdict per if-then rule of the week's plan, in the same order.
  ruleAudits: z.array(z.enum(RULE_VERDICTS).nullable()).max(MAX_RULES),
  biggestWin: z.string().max(280),
  biggestFriction: z.string().max(280),
  nextWeekUpgrade: z.string().max(280),
  // One entry per planned workout missed this week, with the owner's reason.
  misses: z.array(missSchema).max(21).default([]),
  savedAtUtc: z.iso.datetime().nullable(),
});

export const scorecardSchema = z.object({
  morningProtocolDays: z.number(),
  fuelTargetDays: z.object({ hit: z.number(), logged: z.number() }),
  deepWorkBlocks: z.object({ done: z.number(), target: z.number().nullable() }),
  keystonePct: z.number().nullable(),
  weightMedianKg: z.number().nullable(),
  weightChangeKg: z.number().nullable(),
  hrvAvgMs: z.number().nullable(),
  hrvBaselineMs: z.number().nullable(),
  bigRocks: z.object({ done: z.number(), total: z.number() }).nullable(),
});

export const weekHistoryEntrySchema = z.object({
  weekStart: dateKeySchema,
  scorecard: scorecardSchema,
  scores: z
    .object({
      energy: z.number().nullable(),
      training: z.number().nullable(),
      focus: z.number().nullable(),
    })
    .nullable(),
});
export const weekHistorySchema = z.object({
  weeks: z.array(weekHistoryEntrySchema),
});
export type WeekHistoryEntry = z.infer<typeof weekHistoryEntrySchema>;

export type WeekPlan = z.infer<typeof weekPlanSchema>;
export type WeekTargets = z.infer<typeof weekTargetsSchema>;
export type WeekReview = z.infer<typeof weekReviewSchema>;
export type Scorecard = z.infer<typeof scorecardSchema>;
export type DayLog = {
  date: DateKey;
  morningProtocolDone: boolean | null;
  fuelTargetHit: boolean | null;
  deepWorkBlocks: number | null;
  bodyweightKg: number | null;
  hrvMs: number | null;
};

// Neutral starting targets for a first week. Later weeks start from the previous week's.
export const STARTER_TARGETS: WeekTargets = { liftingSessions: 3, cardioSessions: 2, dailyKcal: null, deepWorkBlocks: 5 };

export function emptyPlan(weekStart: DateKey, targets: WeekTargets = STARTER_TARGETS): WeekPlan {
  return {
    weekStart,
    constraintTags: [],
    tightDaysNote: "",
    bigRocks: [
      { area: "work", text: "", done: false },
      { area: "training", text: "", done: false },
      { area: "personal", text: "", done: false },
    ],
    ifThenRules: [],
    targets,
    hardestDay: null,
    backupPlan: "",
    lockedAtUtc: null,
  };
}

export type BigRock = WeekPlan["bigRocks"][number];
export type RockIndex = 0 | 1 | 2;

/** The plan with one big rock changed; the plan always keeps exactly 3. */
export function withRock(plan: WeekPlan, index: RockIndex, change: Partial<BigRock>): WeekPlan {
  const bigRocks: WeekPlan["bigRocks"] = [...plan.bigRocks];
  bigRocks[index] = { ...bigRocks[index], ...change };
  return { ...plan, bigRocks };
}

export function emptyReview(weekStart: DateKey, ruleCount: number): WeekReview {
  return {
    weekStart,
    energyScore: null,
    trainingScore: null,
    focusScore: null,
    stressScore: null,
    painNote: "",
    diagnosis: "",
    ruleAudits: Array.from({ length: ruleCount }, () => null),
    biggestWin: "",
    biggestFriction: "",
    nextWeekUpgrade: "",
    misses: [],
    savedAtUtc: null,
  };
}

/** Week start is done on Sunday evening or Monday: from Saturday on, plan the coming week. */
export function weekToPlan(today: DateKey): DateKey {
  const weekday = weekdayOf(today);
  return weekday === "saturday" || weekday === "sunday" ? addDays(mondayOf(today), 7) : mondayOf(today);
}

/** Week end is done on Friday or Saturday; on Monday the week just ended is still open for review. */
export function weekToReview(today: DateKey): DateKey {
  return weekdayOf(today) === "monday" ? addDays(today, -7) : mondayOf(today);
}

export function isReadyToLock(plan: WeekPlan): boolean {
  const filled = (text: string) => text.trim() !== "";
  return (
    plan.bigRocks.every((rock) => filled(rock.text)) &&
    plan.ifThenRules.every((rule) => filled(rule.obstacle) && filled(rule.ifCue) && filled(rule.thenAction))
  );
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[middle] : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  return value ?? null;
}

function mean(values: number[], minCount: number): number | null {
  return values.length < minCount ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

const roundTo = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;
const numbers = (values: (number | null)[]) => values.filter((value): value is number => value !== null);

const MIN_HRV_READINGS_WEEK = 3;
const MIN_HRV_READINGS_BASELINE = 10;
const KEYSTONES_PER_DAY = 2; // morning protocol and fuel target

/** The week end scorecard, worked out only from stored data. Anything without data stays null. */
export function scorecardFor(weekStart: DateKey, days: DayLog[], plan: WeekPlan | null): Scorecard {
  const weekEnd = addDays(weekStart, 6);
  const inWeek = days.filter((d) => d.date >= weekStart && d.date <= weekEnd);
  const weekBefore = days.filter((d) => d.date >= addDays(weekStart, -7) && d.date < weekStart);
  const baselineDays = days.filter((d) => d.date >= addDays(weekStart, -30) && d.date < weekStart);

  const morningProtocolDays = inWeek.filter((d) => d.morningProtocolDone === true).length;
  const fuelHit = inWeek.filter((d) => d.fuelTargetHit === true).length;
  const fuelLogged = inWeek.filter((d) => d.fuelTargetHit !== null).length;
  const anyKeystoneLogged = inWeek.some((d) => d.morningProtocolDone !== null || d.fuelTargetHit !== null);

  const weightMedianKg = median(numbers(inWeek.map((d) => d.bodyweightKg)));
  const previousMedianKg = median(numbers(weekBefore.map((d) => d.bodyweightKg)));

  return {
    morningProtocolDays,
    fuelTargetDays: { hit: fuelHit, logged: fuelLogged },
    deepWorkBlocks: {
      done: numbers(inWeek.map((d) => d.deepWorkBlocks)).reduce((sum, blocks) => sum + blocks, 0),
      target: plan?.targets.deepWorkBlocks ?? null,
    },
    keystonePct: anyKeystoneLogged ? Math.round(((morningProtocolDays + fuelHit) / (7 * KEYSTONES_PER_DAY)) * 100) : null,
    weightMedianKg: weightMedianKg === null ? null : roundTo(weightMedianKg, 1),
    weightChangeKg:
      weightMedianKg === null || previousMedianKg === null ? null : roundTo(weightMedianKg - previousMedianKg, 1),
    hrvAvgMs: mean(numbers(inWeek.map((d) => d.hrvMs)), MIN_HRV_READINGS_WEEK),
    hrvBaselineMs: mean(numbers(baselineDays.map((d) => d.hrvMs)), MIN_HRV_READINGS_BASELINE),
    bigRocks: plan
      ? {
          done: plan.bigRocks.filter((rock) => rock.done).length,
          total: plan.bigRocks.length,
        }
      : null,
  };
}

function yamlNumber(value: number | null): string {
  return value === null ? "null" : String(value);
}

/** The review as Markdown for a notes app. Free text stays out of the YAML front matter, so it can't break it. */
export function weekReviewMarkdown(review: WeekReview, plan: WeekPlan | null, card: Scorecard): string {
  const { weekStart } = review;
  const week = isoWeekOf(weekStart);
  const isoYear = addDays(weekStart, 3).slice(0, 4); // the week's Thursday decides its year
  const hrvChangePct =
    card.hrvAvgMs !== null && card.hrvBaselineMs !== null ? Math.round(percentChange(card.hrvAvgMs, card.hrvBaselineMs)) : null;
  const frontMatter = [
    "---",
    "type: weekly-review",
    `week: ${isoYear}-W${String(week).padStart(2, "0")}`,
    `week_start: ${weekStart}`,
    `energy: ${yamlNumber(review.energyScore)}`,
    `training: ${yamlNumber(review.trainingScore)}`,
    `focus: ${yamlNumber(review.focusScore)}`,
    `weight_median_kg: ${yamlNumber(card.weightMedianKg)}`,
    `weight_change_kg: ${yamlNumber(card.weightChangeKg)}`,
    `hrv_avg_ms: ${yamlNumber(card.hrvAvgMs === null ? null : Math.round(card.hrvAvgMs))}`,
    `hrv_vs_baseline_pct: ${yamlNumber(hrvChangePct)}`,
    `keystones_pct: ${yamlNumber(card.keystonePct)}`,
    `deep_work_blocks: ${card.deepWorkBlocks.done}`,
    `big_rocks_done: ${yamlNumber(card.bigRocks?.done ?? null)}`,
    "---",
  ];

  const rocks = plan ? plan.bigRocks.map((rock) => `- [${rock.done ? "x" : " "}] ${rock.text}`) : ["No plan was locked for this week."];
  const rules = (plan?.ifThenRules ?? []).map(
    (rule, i) => `- IF ${rule.ifCue} THEN ${rule.thenAction} (${review.ruleAudits[i] ?? "no verdict"})`,
  );

  return [
    ...frontMatter,
    "",
    `# Week ${week} review (${weekStart} to ${addDays(weekStart, 6)})`,
    "",
    "## Big rocks",
    ...rocks,
    "",
    "## Diagnosis",
    review.diagnosis || "None written.",
    "",
    ...(rules.length > 0 ? ["## If-then rules", ...rules, ""] : []),
    "## Reflection",
    `- Biggest win: ${review.biggestWin}`,
    `- Biggest friction: ${review.biggestFriction}`,
    `- System upgrade for next week: ${review.nextWeekUpgrade}`,
    "",
  ].join("\n");
}
