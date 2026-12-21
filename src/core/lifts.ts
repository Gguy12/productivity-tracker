import { z } from "zod";
import { addDays, mondayOf, type DateKey } from "./dates";

export const MUSCLE_GROUPS = [
  "chest",
  "back",
  "quads",
  "hamstrings",
  "delts",
  "biceps",
  "triceps",
  "core",
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const liftSetSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workoutName: z.string(),
  exerciseName: z.string().min(1),
  setNumber: z.number().int().min(1),
  setType: z.enum(["WARMUP", "WORKING"]),
  weightKg: z.number().min(0).nullable(),
  reps: z.number().int().min(0).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
});
export type LiftSet = z.infer<typeof liftSetSchema>;

export const targetBandSchema = z.object({
  minSets: z.number().int().min(0),
  maxSets: z.number().int().min(0),
});
export type TargetBand = z.infer<typeof targetBandSchema>;
export type BodyweightEntry = { date: DateKey; bodyweightKg: number };

// Common starting bands (sets per week) until the owner sets their own.
export const DEFAULT_TARGET_BANDS: Record<MuscleGroup, TargetBand> = {
  chest: { minSets: 10, maxSets: 20 },
  back: { minSets: 10, maxSets: 20 },
  quads: { minSets: 10, maxSets: 20 },
  hamstrings: { minSets: 8, maxSets: 16 },
  delts: { minSets: 8, maxSets: 16 },
  biceps: { minSets: 6, maxSets: 12 },
  triceps: { minSets: 6, maxSets: 12 },
  core: { minSets: 4, maxSets: 12 },
};

const WORKING_RPE = 7;

export function epleyKg(
  weightKg: number | null,
  reps: number | null,
): number | null {
  if (weightKg === null || reps === null || reps < 1 || weightKg <= 0)
    return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

export type TopSet = { weightKg: number; reps: number; rpe: number | null };
export type E1rmPoint = {
  date: DateKey;
  e1rmKg: number;
  topSet: TopSet;
  isPr: boolean;
};

/** Each day's best working-set estimate for one exercise, oldest first. A record beats every earlier day. */
export function e1rmHistory(
  sets: LiftSet[],
  exerciseName: string,
): E1rmPoint[] {
  const bestByDay = new Map<DateKey, { e1rmKg: number; topSet: TopSet }>();
  for (const s of sets) {
    if (s.exerciseName !== exerciseName || s.setType !== "WORKING") continue;
    const e1rmKg = epleyKg(s.weightKg, s.reps);
    if (e1rmKg === null || s.weightKg === null || s.reps === null) continue;
    const best = bestByDay.get(s.date);
    if (!best || e1rmKg > best.e1rmKg)
      bestByDay.set(s.date, {
        e1rmKg,
        topSet: { weightKg: s.weightKg, reps: s.reps, rpe: s.rpe },
      });
  }
  let record = 0;
  return [...bestByDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, best]) => {
      const isPr = best.e1rmKg > record;
      record = Math.max(record, best.e1rmKg);
      return { date, ...best, isPr };
    });
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? 0;
  return sorted.length % 2 === 1
    ? upper
    : ((sorted[middle - 1] ?? 0) + upper) / 2;
}

function medianWeightAround(
  weights: BodyweightEntry[],
  date: DateKey,
): number | null {
  const from = addDays(date, -6);
  return median(
    weights
      .filter((w) => w.date >= from && w.date <= date)
      .map((w) => w.bodyweightKg),
  );
}

/** Estimates per kg of body weight (7-day median), so strength gains can be told apart from weight gains. */
export function perBodyweight(points: E1rmPoint[], weights: BodyweightEntry[]) {
  return points.map((point) => {
    const bodyweightKg = medianWeightAround(weights, point.date);
    return {
      ...point,
      value: bodyweightKg === null ? null : point.e1rmKg / bodyweightKg,
    };
  });
}

/** The most-trained exercises, by working sets: the anchor lifts to chart. */
export function topExercises(sets: LiftSet[], count: number): string[] {
  const counts = new Map<string, number>();
  for (const s of sets)
    if (s.setType === "WORKING")
      counts.set(s.exerciseName, (counts.get(s.exerciseName) ?? 0) + 1);
  return [...counts.entries()]
    .sort(([nameA, a], [nameB, b]) => b - a || nameA.localeCompare(nameB))
    .slice(0, count)
    .map(([name]) => name);
}

// Ordered: the first matching rule wins, so "leg curl" is hamstrings before "curl" is biceps.
const GUESS_RULES: [RegExp, MuscleGroup][] = [
  [
    /leg curl|rdl|romanian|deadlift|good morning|hamstring|nordic/i,
    "hamstrings",
  ],
  [/squat|leg press|lunge|split squat|leg extension|hack/i, "quads"],
  [/tricep|pushdown|skull|close.grip|overhead extension|dip/i, "triceps"],
  [/curl|bicep/i, "biceps"],
  [
    /lateral raise|rear delt|overhead press|shoulder press|military|face pull|ohp/i,
    "delts",
  ],
  [/pull.?up|chin.?up|row|pulldown|lat /i, "back"],
  [/bench|chest|fly|press|push.?up/i, "chest"],
  [/plank|crunch|leg raise|ab |abs|core|wheel|pallof/i, "core"],
];

export function guessMuscleGroup(exerciseName: string): MuscleGroup | null {
  return (
    GUESS_RULES.find(([pattern]) => pattern.test(exerciseName))?.[1] ?? null
  );
}

export type MuscleVolume = {
  setsByGroup: Record<MuscleGroup, number>;
  setsWithoutRpe: number;
  unmappedExercises: string[];
};

/** Working sets at RPE 7+ per muscle group over the 7 days ending today. Sets without RPE are counted apart, not guessed. */
export function workingSetsByMuscle(
  sets: LiftSet[],
  groupOf: Partial<Record<string, MuscleGroup>>,
  today: DateKey,
): MuscleVolume {
  const from = addDays(today, -6);
  const setsByGroup = Object.fromEntries(
    MUSCLE_GROUPS.map((group) => [group, 0]),
  ) as Record<MuscleGroup, number>;
  const unmapped = new Set<string>();
  let setsWithoutRpe = 0;
  for (const s of sets) {
    if (s.setType !== "WORKING" || s.date < from || s.date > today) continue;
    const group = groupOf[s.exerciseName];
    if (group === undefined) {
      unmapped.add(s.exerciseName);
      continue;
    }
    if (s.rpe === null) setsWithoutRpe++;
    else if (s.rpe >= WORKING_RPE) setsByGroup[group]++;
  }
  return {
    setsByGroup,
    setsWithoutRpe,
    unmappedExercises: [...unmapped].sort(),
  };
}

export function muscleStatus(
  sets: number,
  band: TargetBand,
): "under" | "in" | "over" {
  if (sets < band.minSets) return "under";
  return sets > band.maxSets ? "over" : "in";
}

const roundTo1 = (value: number) => Math.round(value * 10) / 10;

/** Weekly strength (mean of anchor lifts' best e1RM, each indexed to its first week) next to body weight, both from 100. */
export function bulkEfficiency(
  sets: LiftSet[],
  anchors: string[],
  weights: BodyweightEntry[],
) {
  const weeklyBest = anchors.map((exercise) => {
    const byWeek = new Map<DateKey, number>();
    for (const point of e1rmHistory(sets, exercise)) {
      const week = mondayOf(point.date);
      byWeek.set(week, Math.max(byWeek.get(week) ?? 0, point.e1rmKg));
    }
    return byWeek;
  });
  const weeks = [
    ...new Set(weeklyBest.flatMap((byWeek) => [...byWeek.keys()])),
  ].sort();
  const firstWeight = median(
    weights
      .filter((w) => mondayOf(w.date) === weeks[0])
      .map((w) => w.bodyweightKg),
  );

  return weeks.map((weekStart) => {
    const ratios = weeklyBest.flatMap((byWeek) => {
      const best = byWeek.get(weekStart);
      const first = [...byWeek.entries()].sort(([a], [b]) =>
        a.localeCompare(b),
      )[0]?.[1];
      return best === undefined || first === undefined ? [] : [best / first];
    });
    const weekWeight = median(
      weights
        .filter((w) => mondayOf(w.date) === weekStart)
        .map((w) => w.bodyweightKg),
    );
    return {
      weekStart,
      strengthIndex: roundTo1(
        (ratios.reduce((sum, r) => sum + r, 0) / ratios.length) * 100,
      ),
      bodyweightIndex:
        weekWeight === null || firstWeight === null
          ? null
          : roundTo1((weekWeight / firstWeight) * 100),
    };
  });
}

export type Session = {
  date: DateKey;
  workoutName: string;
  workingSets: number;
  avgRpe: number | null;
  prs: number;
  sets: LiftSet[];
};

/** Sessions (a day and workout name), newest first. A record is an exercise that set a new best e1RM that day. */
export function sessionsOf(sets: LiftSet[]): Session[] {
  const prDays = new Set<string>();
  for (const exercise of new Set(sets.map((s) => s.exerciseName))) {
    for (const point of e1rmHistory(sets, exercise))
      if (point.isPr) prDays.add(`${point.date}|${exercise}`);
  }
  const byKey = new Map<string, LiftSet[]>();
  for (const s of sets) {
    const key = `${s.date}|${s.workoutName}`;
    byKey.set(key, [...(byKey.get(key) ?? []), s]);
  }
  return [...byKey.values()]
    .map((sessionSets) => {
      const first = sessionSets[0] as LiftSet;
      const working = sessionSets.filter((s) => s.setType === "WORKING");
      const rpes = working.flatMap((s) => (s.rpe === null ? [] : [s.rpe]));
      const exercises = new Set(working.map((s) => s.exerciseName));
      return {
        date: first.date,
        workoutName: first.workoutName,
        workingSets: working.length,
        avgRpe:
          rpes.length === 0
            ? null
            : roundTo1(rpes.reduce((sum, r) => sum + r, 0) / rpes.length),
        prs: [...exercises].filter((exercise) =>
          prDays.has(`${first.date}|${exercise}`),
        ).length,
        sets: sessionSets,
      };
    })
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.workoutName.localeCompare(b.workoutName),
    );
}
