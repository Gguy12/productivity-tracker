import { addDays, weekStartOf, type DateKey } from "./dates";
import { MUSCLE_GROUPS, type MuscleGroup, type TargetBand } from "./lifts";
import type { Signal } from "./signals";
import type { WeekPlan } from "./week";

/** One goal the owner set that this week is falling behind on, with the numbers behind it. */
export type FocusItem = { id: string; title: string; detail: string; href?: string; severity: number };

export type FocusInputs = {
  today: DateKey;
  /** This week's Kickoff plan, if one was saved. */
  plan: Pick<WeekPlan, "targets" | "bigRocks"> | null;
  /** The weekly workout goal set in LiftTrack, used for lifting when there is no plan. */
  liftTrackGoal: number | null;
  liftSessionsDone: number;
  cardioSessionsDone: number;
  deepWorkBlocksDone: number;
  /** Working sets per muscle group over the last 7 days. */
  muscleSets: Record<MuscleGroup, number>;
  muscleTargets: Record<MuscleGroup, TargetBand>;
  weight: Pick<Signal, "verdict" | "severity" | "why"> | null;
};

const DAYS_IN_WEEK = 7;
// Big rocks are only nagged about once half the week is gone.
const ROCKS_FROM_DAY = 4;
const MAX_MUSCLES = 2;
const MAX_ITEMS = 5;
// Fixed weights for items that have no natural "how far behind" number.
const ROCK_SEVERITY = 0.3;
const WEIGHT_SEVERITY = 0.5;
const NO_PLAN_SEVERITY = 0.2;

const dayOfWeek = (today: DateKey) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${weekStartOf(today)}T00:00:00Z`)) / 86_400_000) + 1;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A weekly target behind the pace that would reach it by Saturday. Null when on pace or without a target. */
function behindPace(id: string, title: string, done: number, target: number | null, day: number): FocusItem | null {
  if (target === null || target === 0 || done >= target) return null;
  const expected = (target * day) / DAYS_IN_WEEK;
  if (done >= Math.floor(expected)) return null;
  const daysLeft = DAYS_IN_WEEK - day + 1;
  return { id, title, detail: `${done} of ${target} done, ${plural(daysLeft, "day")} left.`, severity: (expected - done) / target };
}

function musclesUnder(sets: Record<MuscleGroup, number>, targets: Record<MuscleGroup, TargetBand>): FocusItem[] {
  // With nothing lifted, every group would be "under": the lifting item already says it.
  if (MUSCLE_GROUPS.every((group) => sets[group] === 0)) return [];
  return MUSCLE_GROUPS.filter((group) => sets[group] < targets[group].minSets)
    .map((group) => {
      const band = targets[group];
      return {
        id: `muscle-${group}`,
        title: capitalize(group),
        detail: `${plural(sets[group], "working set")} in 7 days; your band is ${band.minSets} to ${band.maxSets}.`,
        severity: (band.minSets - sets[group]) / band.minSets,
      };
    })
    .sort((a, b) => b.severity - a.severity)
    .slice(0, MAX_MUSCLES);
}

/** The goals this week is not getting to, furthest behind first. Empty when everything is on pace. */
export function focusItems(input: FocusInputs): FocusItem[] {
  const day = dayOfWeek(input.today);
  const targets = input.plan?.targets;
  const items: (FocusItem | null)[] = [
    behindPace("lifting", "Lifting sessions", input.liftSessionsDone, targets?.liftingSessions ?? input.liftTrackGoal, day),
    behindPace("cardio", "Cardio sessions", input.cardioSessionsDone, targets?.cardioSessions ?? null, day),
    behindPace("deep-work", "Deep work blocks", input.deepWorkBlocksDone, targets?.deepWorkBlocks ?? null, day),
    ...(input.plan !== null && day >= ROCKS_FROM_DAY
      ? input.plan.bigRocks.map((rock, i) =>
          rock.done || rock.text.trim() === ""
            ? null
            : { id: `rock-${i}`, title: rock.text, detail: `Big rock for ${rock.area}, not done yet. ${plural(DAYS_IN_WEEK - day + 1, "day")} left.`, severity: ROCK_SEVERITY },
        )
      : []),
    ...musclesUnder(input.muscleSets, input.muscleTargets),
    input.weight?.verdict === "slipping" ? { id: "weight", title: "Body weight", detail: input.weight.why, severity: WEIGHT_SEVERITY } : null,
    input.plan === null
      ? { id: "kickoff", title: "No Kickoff for this week", detail: "Set this week's targets so Home can tell what you're behind on.", href: "#kickoff", severity: NO_PLAN_SEVERITY }
      : null,
  ];
  return items
    .filter((item): item is FocusItem => item !== null)
    .sort((a, b) => b.severity - a.severity)
    .slice(0, MAX_ITEMS);
}

/** Working sets per muscle group over the 7 days ending today. LiftTrack sets carry no RPE, so every working set counts. */
export function workingSetsLast7Days(
  sets: { date: DateKey; exerciseName: string; setType: string }[],
  groupOf: Partial<Record<string, MuscleGroup>>,
  today: DateKey,
): Record<MuscleGroup, number> {
  const from = addDays(today, -6);
  const counts = Object.fromEntries(MUSCLE_GROUPS.map((group) => [group, 0])) as Record<MuscleGroup, number>;
  for (const s of sets) {
    const group = groupOf[s.exerciseName];
    if (s.setType === "WORKING" && group !== undefined && s.date >= from && s.date <= today) counts[group]++;
  }
  return counts;
}
