import type { DateKey } from "../../core/dates";
import type { MuscleGroup } from "../../core/lifts";
import type { SignalInputs, WorkoutGoal } from "../../core/signals";
import { loadDayReadings } from "./checkins";
import { loadCardioSessions } from "./heart";
import { loadMuscleGroups, loadSets } from "./lifts";
import { loadSchedule, loadWorkoutGoals } from "./lifttrack";
import type { SqlDatabase } from "./sql";

/** Everything the trend signals and week summaries need, from `since` up to `today`, plus goals from `since`. */
export type TrainingInputs = Omit<SignalInputs, "muscleGroups"> & { muscleGroups: Record<string, MuscleGroup>; goals: WorkoutGoal[] };

export async function loadTrainingInputs(db: SqlDatabase, today: DateKey, since: DateKey): Promise<TrainingInputs> {
  const [sets, sessions, days, scheduled, goals] = await Promise.all([
    loadSets(db, since),
    loadCardioSessions(db),
    loadDayReadings(db, since, today),
    loadSchedule(db, since),
    loadWorkoutGoals(db, since),
  ]);
  const exercises = [...new Set(sets.map((s) => s.exerciseName))];
  const muscleGroups: Record<string, MuscleGroup> = Object.fromEntries(
    (await loadMuscleGroups(db, exercises)).flatMap((m) => (m.muscleGroup === null ? [] : [[m.exerciseName, m.muscleGroup]])),
  );
  return {
    today,
    sets: sets.filter((s) => s.date <= today),
    sessions: sessions.filter((s) => s.date >= since && s.date <= today),
    days,
    scheduled,
    goals,
    muscleGroups,
  };
}
