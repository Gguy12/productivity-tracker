import { addDays, weekStartOf, type DateKey } from "./dates";
import { impossibleReasons, type CardioSession } from "./heart";
import { epleyKg, median, MUSCLE_GROUPS, topExercises, type LiftSet, type MuscleGroup } from "./lifts";

// Each signal compares the last 2 finished weeks with the owner's own 6 weeks before them.
export const TREND_WEEKS = 12;
const RECENT_WEEKS = 2;
const BASELINE_WEEKS = 6;
const MIN_BASELINE_WEEKS = 3;
// A change smaller than this share of the usual level is noise, even when the weeks are very regular.
const MIN_BAND_SHARE = 0.1;
// Lean bulk for trained lifters: 0.25 to 0.5% of body weight a week. Faster adds mostly fat; under 0.1% is no bulk.
const FAST_GAIN_PCT_PER_WEEK = 0.5;
const FLAT_GAIN_PCT_PER_WEEK = 0.1;
// The lifts trained most, whose estimated 1RM shows whether the program is working.
const STRENGTH_LIFTS = 3;

export type Verdict = "slipping" | "exceptional" | "steady" | "not-enough-data";
export type WeekValue = { weekStart: DateKey; value: number | null };
export type Signal = {
  id: string;
  label: string;
  unit: string;
  /** Which way is good. Body weight is judged by its rate instead. */
  goodWhen: "up" | "down" | "in-range";
  weeks: WeekValue[];
  recent: number | null;
  /** The owner's usual range: mean ± spread of the baseline weeks. */
  baseline: { mean: number; low: number; high: number } | null;
  verdict: Verdict;
  /** How far past the usual range, for putting the worst first. 0 when steady. */
  severity: number;
  /** One sentence with the numbers behind the verdict. */
  why: string;
};

export type ScheduledWorkout = { date: DateKey; workoutName: string };
export type WorkoutGoal = { weekStart: DateKey; goal: number };
export type DayReading = { date: DateKey; bodyweightKg: number | null; hrvMs: number | null; restingHrBpm: number | null };

export type SignalInputs = {
  today: DateKey;
  sets: LiftSet[];
  sessions: CardioSession[];
  days: DayReading[];
  scheduled: ScheduledWorkout[];
  muscleGroups: Partial<Record<string, MuscleGroup>>;
};

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places;
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const known = (values: (number | null)[]): number[] => values.filter((v): v is number => v !== null);

/** The first days (Sundays) of the last 12 finished weeks, oldest first. The current week is left out: it isn't over. */
export function trendWeeks(today: DateKey): DateKey[] {
  const lastWeek = addDays(weekStartOf(today), -7);
  return Array.from({ length: TREND_WEEKS }, (_, i) => addDays(lastWeek, -7 * (TREND_WEEKS - 1 - i)));
}

const inWeek = (date: DateKey, weekStart: DateKey) => date >= weekStart && date <= addDays(weekStart, 6);

/** A lift session is one workout on one day. Warm-up only days don't count. */
export function liftSessions(sets: LiftSet[]): { date: DateKey; workoutName: string }[] {
  const keys = new Set(sets.filter((s) => s.setType === "WORKING").map((s) => `${s.date}|${s.workoutName}`));
  return [...keys].sort().map((key) => {
    const [date = "", workoutName = ""] = key.split("|");
    return { date, workoutName };
  });
}

/** Cardio sessions that are real: watch glitches stay out of every count. */
const realSessions = (sessions: CardioSession[]) => sessions.filter((s) => impossibleReasons(s).length === 0);

/** Scheduled workouts on days before today with no lift session that day. */
export function missedWorkouts(scheduled: ScheduledWorkout[], sets: LiftSet[], today: DateKey): ScheduledWorkout[] {
  const liftDays = new Set(liftSessions(sets).map((s) => s.date));
  return scheduled.filter((w) => w.date < today && !liftDays.has(w.date)).sort((a, b) => a.date.localeCompare(b.date));
}

type Dated = { date: DateKey; amount: number };
const firstSeen = (scheduled: ScheduledWorkout[]): Dated[] => {
  const first = earliest(scheduled.map((w) => w.date));
  return first === null ? [] : [{ date: first, amount: 0 }];
};

const earliest = (dates: DateKey[]): DateKey | null => (dates.length === 0 ? null : dates.reduce((a, b) => (a < b ? a : b)));

const once = (dates: DateKey[]): Dated[] => dates.map((date) => ({ date, amount: 1 }));

/** Weekly totals. Weeks before the first record of a source are missing, not zero, so a new app doesn't look like a slump. */
function totalPerWeek(items: Dated[], weeks: DateKey[]): WeekValue[] {
  const firstDate = earliest(items.map((i) => i.date));
  return weeks.map((weekStart) => ({
    weekStart,
    value: firstDate === null || addDays(weekStart, 6) < firstDate ? null : round(items.filter((i) => inWeek(i.date, weekStart)).reduce((sum, i) => sum + i.amount, 0), 1),
  }));
}

/** Judges the recent weeks against the baseline weeks. Missing weeks are skipped, never filled in. */
export function judge(
  base: Omit<Signal, "recent" | "baseline" | "verdict" | "severity" | "why">,
  format: (value: number) => string,
): Signal {
  const values = base.weeks.map((w) => w.value);
  const recentValues = known(values.slice(-RECENT_WEEKS));
  const baselineValues = known(values.slice(-(RECENT_WEEKS + BASELINE_WEEKS), -RECENT_WEEKS));
  if (recentValues.length === 0 || baselineValues.length < MIN_BASELINE_WEEKS) {
    const have = baselineValues.length + recentValues.length;
    return { ...base, recent: null, baseline: null, verdict: "not-enough-data", severity: 0, why: `Not enough data yet: ${have} of ${MIN_BASELINE_WEEKS + 1} weeks needed.` };
  }
  const recent = mean(recentValues);
  const usual = mean(baselineValues);
  const spread = Math.sqrt(mean(baselineValues.map((v) => (v - usual) ** 2)));
  const half = Math.max(spread, Math.abs(usual) * MIN_BAND_SHARE, Number.EPSILON);
  const baseline = { mean: round(usual, 1), low: round(usual - half, 1), high: round(usual + half, 1) };
  const distance = (recent - usual) / half;
  const better = base.goodWhen === "down" ? distance < -1 : distance > 1;
  const worse = base.goodWhen === "down" ? distance > 1 : distance < -1;
  const verdict: Verdict = better ? "exceptional" : worse ? "slipping" : "steady";
  const why = `Last 2 weeks ${format(recent)} a week, usual ${format(usual)} (range ${format(baseline.low)} to ${format(baseline.high)}).`;
  return { ...base, recent: round(recent, 1), baseline, verdict, severity: verdict === "steady" ? 0 : round(Math.abs(distance) - 1, 2), why };
}

const count = (n: number) => String(round(n, 1));
const kg = (n: number) => `${Math.round(n).toLocaleString("en-US")} kg`;
const minutes = (n: number) => `${Math.round(n)} min`;

/** Body weight on a lean bulk: the weekly median, judged by its rate of change over the last 2 weeks. */
export function weightSignal(days: DayReading[], weeks: DateKey[]): Signal {
  const weekly = weeks.map((weekStart) => ({
    weekStart,
    value: median(known(days.filter((d) => inWeek(d.date, weekStart)).map((d) => d.bodyweightKg))),
  }));
  const base = { id: "weight", label: "Body weight", unit: "kg", goodWhen: "in-range" as const, weeks: weekly.map((w) => ({ ...w, value: w.value === null ? null : round(w.value, 1) })) };
  const now = weekly.at(-1)?.value ?? null;
  const before = weekly.at(-(RECENT_WEEKS + 1))?.value ?? null;
  if (now === null || before === null || before === 0) {
    return { ...base, recent: null, baseline: null, verdict: "not-enough-data", severity: 0, why: "Not enough data yet: needs weigh-ins last week and 3 weeks ago." };
  }
  const ratePct = ((now - before) / before / RECENT_WEEKS) * 100;
  const rate = `${ratePct >= 0 ? "+" : ""}${round(ratePct, 2)}% a week (${round(before, 1)} to ${round(now, 1)} kg)`;
  if (ratePct < 0) return { ...base, recent: round(now, 1), baseline: null, verdict: "slipping", severity: round(-ratePct, 2), why: `Losing weight on a bulk: ${rate}.` };
  if (ratePct > FAST_GAIN_PCT_PER_WEEK) {
    return { ...base, recent: round(now, 1), baseline: null, verdict: "slipping", severity: round(ratePct - FAST_GAIN_PCT_PER_WEEK, 2), why: `Gaining faster than a lean bulk: ${rate}.` };
  }
  if (ratePct < FLAT_GAIN_PCT_PER_WEEK) {
    return { ...base, recent: round(now, 1), baseline: null, verdict: "slipping", severity: round(FLAT_GAIN_PCT_PER_WEEK - ratePct, 2), why: `Barely gaining on a bulk: ${rate}.` };
  }
  return { ...base, recent: round(now, 1), baseline: null, verdict: "steady", severity: 0, why: `On track for a lean bulk: ${rate}.` };
}

/** Every trend the app watches, each judged against the owner's own recent normal. */
export function signals(input: SignalInputs): Signal[] {
  const weeks = trendWeeks(input.today);
  const working = input.sets.filter((s) => s.setType === "WORKING");
  const lifts = liftSessions(input.sets);
  const cardio = realSessions(input.sessions);
  const firstLift = earliest(working.map((s) => s.date));
  const weighIns = input.days.filter((d) => d.bodyweightKg !== null).map((d) => d.date);

  const weekly = (id: string, label: string, unit: string, goodWhen: "up" | "down", weekValues: WeekValue[], format: (n: number) => string) =>
    judge({ id, label, unit, goodWhen, weeks: weekValues }, format);

  const volumePerSession = weeks.map((weekStart) => {
    const sessionCount = lifts.filter((s) => inWeek(s.date, weekStart)).length;
    const load = working.filter((s) => inWeek(s.date, weekStart)).reduce((sum, s) => sum + (s.weightKg ?? 0) * (s.reps ?? 0), 0);
    return { weekStart, value: sessionCount === 0 ? null : Math.round(load / sessionCount) };
  });

  const average = (pick: (d: DayReading) => number | null) =>
    weeks.map((weekStart) => {
      const values = known(input.days.filter((d) => inWeek(d.date, weekStart)).map(pick));
      return { weekStart, value: values.length === 0 ? null : round(mean(values), 1) };
    });

  const missed = missedWorkouts(input.scheduled, input.sets, input.today).map((w) => w.date);

  const muscleSignals = MUSCLE_GROUPS.map((group) => {
    const groupSets = working.filter((s) => input.muscleGroups[s.exerciseName] === group).map((s) => s.date);
    // Weeks before the first lift are missing for every group, so a group that was never trained reads as 0, not missing.
    const items = [...once(groupSets), ...(firstLift === null ? [] : [{ date: firstLift, amount: 0 }])];
    return weekly(`sets-${group}`, `${group[0]?.toUpperCase() ?? ""}${group.slice(1)} sets`, "sets", "up", totalPerWeek(items, weeks), count);
  });

  const strengthSignals = topExercises(working, STRENGTH_LIFTS).map((name) => {
    const best = weeks.map((weekStart) => {
      const estimates = known(working.filter((s) => s.exerciseName === name && inWeek(s.date, weekStart)).map((s) => epleyKg(s.weightKg, s.reps)));
      return { weekStart, value: estimates.length === 0 ? null : round(Math.max(...estimates), 1) };
    });
    return weekly(`e1rm-${name}`, `${name}, estimated 1RM`, "kg", "up", best, (n) => `${round(n, 1)} kg`);
  });

  return [
    ...strengthSignals,
    weekly("workouts", "Workouts done", "workouts", "up", totalPerWeek(once([...lifts.map((s) => s.date), ...cardio.map((s) => s.date)]), weeks), count),
    // Counting starts at the first day LiftTrack's schedule was seen; before that nothing was known to be planned.
    weekly("missed", "Planned workouts missed", "workouts", "down", totalPerWeek([...once(missed), ...firstSeen(input.scheduled)], weeks), count),
    weekly("working-sets", "Working sets", "sets", "up", totalPerWeek(once(working.map((s) => s.date)), weeks), count),
    weekly("volume-per-session", "Volume per lift session", "kg", "up", volumePerSession, kg),
    ...muscleSignals,
    weekly("cardio-minutes", "Cardio minutes", "min", "up", totalPerWeek(cardio.map((s) => ({ date: s.date, amount: s.durationSec / 60 })), weeks), minutes),
    weekly("weigh-ins", "Days weighed in", "days", "up", totalPerWeek(once(weighIns), weeks), count),
    weightSignal(input.days, weeks),
    weekly("resting-hr", "Resting heart rate", "bpm", "down", average((d) => d.restingHrBpm), (n) => `${round(n, 1)} bpm`),
    weekly("hrv", "HRV", "ms", "up", average((d) => d.hrvMs), (n) => `${round(n, 1)} ms`),
  ];
}

export type SignalGroups = { slipping: Signal[]; exceptional: Signal[]; steady: Signal[]; notEnoughData: Signal[] };
const SHOWN_PER_GROUP = 3;

/** Home shows the 3 worst slipping and the 3 best exceptional signals; the rest fold away. */
export function groupSignals(all: Signal[]): SignalGroups {
  const bySeverity = (verdict: Verdict) => all.filter((s) => s.verdict === verdict).sort((a, b) => b.severity - a.severity);
  const slipping = bySeverity("slipping");
  const exceptional = bySeverity("exceptional");
  return {
    slipping: slipping.slice(0, SHOWN_PER_GROUP),
    exceptional: exceptional.slice(0, SHOWN_PER_GROUP),
    steady: [...slipping.slice(SHOWN_PER_GROUP), ...exceptional.slice(SHOWN_PER_GROUP), ...bySeverity("steady")],
    notEnoughData: all.filter((s) => s.verdict === "not-enough-data"),
  };
}

export type WeekTraining = {
  weekStart: DateKey;
  /** Lift sessions and real cardio sessions, up to today. */
  done: number;
  liftSessions: number;
  goal: number | null;
  missed: ScheduledWorkout[];
};

/** One week's workouts done against the goal, and the planned workouts missed before today. */
export function weekTraining(input: SignalInputs, goals: WorkoutGoal[], weekStart: DateKey): WeekTraining {
  const upToToday = (date: DateKey) => inWeek(date, weekStart) && date <= input.today;
  const liftSessionCount = liftSessions(input.sets).filter((s) => upToToday(s.date)).length;
  return {
    weekStart,
    done: liftSessionCount + realSessions(input.sessions).filter((s) => upToToday(s.date)).length,
    liftSessions: liftSessionCount,
    goal: goals.find((g) => g.weekStart === weekStart)?.goal ?? null,
    missed: missedWorkouts(input.scheduled, input.sets, input.today).filter((w) => inWeek(w.date, weekStart)),
  };
}

export type ThisWeek = WeekTraining & {
  daysLeft: number;
  next: ScheduledWorkout | null;
  /** Last week's count and goal, to warn against a second week under goal in a row. */
  lastWeek: { done: number; goal: number | null };
};

/** This week so far: workouts done against the goal, what was missed and the next planned workout. */
export function thisWeek(input: SignalInputs, goals: WorkoutGoal[]): ThisWeek {
  const weekStart = weekStartOf(input.today);
  const lifts = liftSessions(input.sets);
  const upcoming = input.scheduled
    .filter((w) => w.date >= input.today && !lifts.some((s) => s.date === w.date && s.workoutName === w.workoutName))
    .sort((a, b) => a.date.localeCompare(b.date));
  const previous = weekTraining(input, goals, addDays(weekStart, -7));
  return {
    ...weekTraining(input, goals, weekStart),
    // Today still counts as a day left.
    daysLeft: Math.round((Date.parse(`${addDays(weekStart, 6)}T00:00:00Z`) - Date.parse(`${input.today}T00:00:00Z`)) / 86_400_000) + 1,
    next: upcoming[0] ?? null,
    lastWeek: { done: previous.done, goal: previous.goal },
  };
}

/** The first day from today to Saturday, the week's last day, with nothing scheduled, to move a missed workout to. Null when the week is full. */
export function freeDayThisWeek(scheduled: ScheduledWorkout[], today: DateKey): DateKey | null {
  const weekEnd = addDays(weekStartOf(today), 6);
  for (let day = today; day <= weekEnd; day = addDays(day, 1)) if (!scheduled.some((w) => w.date === day)) return day;
  return null;
}

export type ConsistencyWeek = { weekStart: DateKey; done: number | null; goal: number | null };

/** Planned against done for each of the last 12 finished weeks. */
export function consistencyWeeks(input: SignalInputs, goals: WorkoutGoal[]): ConsistencyWeek[] {
  const done = signals(input).find((s) => s.id === "workouts")?.weeks ?? [];
  return trendWeeks(input.today).map((weekStart, i) => ({
    weekStart,
    done: done[i]?.value ?? null,
    goal: goals.find((g) => g.weekStart === weekStart)?.goal ?? null,
  }));
}

export type DataToCheck = { date: DateKey; what: string; reasons: string[] };

// An easy run is rarely faster than 4:00 per km; faster with the heart rate in zones 1 to 2 points at a wrong sport or a
// heart-rate glitch.
const EASY_PACE_LIMIT_SEC_PER_KM = 240;
const EASY_SHARE = 0.8;

function easyPaceReason(s: CardioSession): string | null {
  if (s.sport !== "RUN" || s.distanceM === null || s.distanceM <= 0 || s.zone12Sec === null || s.durationSec <= 0) return null;
  const paceSec = s.durationSec / (s.distanceM / 1000);
  if (s.zone12Sec / s.durationSec < EASY_SHARE || paceSec >= EASY_PACE_LIMIT_SEC_PER_KM) return null;
  const whole = Math.round(paceSec);
  return `Pace ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")} per km with the heart rate in Zone 2`;
}

/** Cardio sessions in the trend window that can't be right, so the owner can fix or delete them at the source. */
export function dataToCheck(sessions: CardioSession[], today: DateKey): DataToCheck[] {
  const from = trendWeeks(today)[0] ?? today;
  return sessions
    .filter((s) => s.date >= from && s.date <= today)
    .map((s) => {
      const easy = easyPaceReason(s);
      return { date: s.date, what: s.sport === "RUN" ? "Run" : "Swim", reasons: [...impossibleReasons(s), ...(easy === null ? [] : [easy])] };
    })
    .filter((s) => s.reasons.length > 0);
}
