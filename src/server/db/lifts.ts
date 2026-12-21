import type { DateKey } from "../../core/dates";
import {
  DEFAULT_TARGET_BANDS,
  guessMuscleGroup,
  liftSetSchema,
  MUSCLE_GROUPS,
  type BodyweightEntry,
  type LiftSet,
  type MuscleGroup,
  type TargetBand,
} from "../../core/lifts";
import type { SqlDatabase } from "./sql";

const SOURCE_CSV = "lifttrack-csv";
// D1 runs a batch as one transaction; smaller batches keep each request short.
const BATCH_SIZE = 50;

export async function loadSets(
  db: SqlDatabase,
  since: DateKey | null,
): Promise<LiftSet[]> {
  const { results } = await db
    .prepare(
      `SELECT date, workout_name, exercise_name, set_number, set_type, weight_kg, reps, rpe FROM lift_sets
       WHERE date >= ? ORDER BY date, exercise_name, set_number`,
    )
    .bind(since ?? "0000-01-01")
    .all();
  return results.map((row) =>
    liftSetSchema.parse({
      date: row.date,
      workoutName: row.workout_name,
      exerciseName: row.exercise_name,
      setNumber: row.set_number,
      setType: row.set_type,
      weightKg: row.weight_kg,
      reps: row.reps,
      rpe: row.rpe,
    }),
  );
}

/** Adds or replaces sets: the same day, exercise and set number is one set, so a repeated import changes nothing. */
export async function upsertSets(
  db: SqlDatabase,
  sets: LiftSet[],
): Promise<void> {
  const statement = db.prepare(
    `INSERT INTO lift_sets (date, workout_name, exercise_name, set_number, set_type, weight_kg, reps, rpe, source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (date, exercise_name, set_number) DO UPDATE SET
       workout_name = excluded.workout_name, set_type = excluded.set_type, weight_kg = excluded.weight_kg,
       reps = excluded.reps, rpe = excluded.rpe, source = excluded.source`,
  );
  for (let start = 0; start < sets.length; start += BATCH_SIZE) {
    await db.batch(
      sets
        .slice(start, start + BATCH_SIZE)
        .map((s) =>
          statement.bind(
            s.date,
            s.workoutName,
            s.exerciseName,
            s.setNumber,
            s.setType,
            s.weightKg,
            s.reps,
            s.rpe,
            SOURCE_CSV,
          ),
        ),
    );
  }
}

export async function loadBodyweights(
  db: SqlDatabase,
  since: DateKey | null,
): Promise<BodyweightEntry[]> {
  const { results } = await db
    .prepare(
      "SELECT date, bodyweight_kg FROM daily_logs WHERE bodyweight_kg IS NOT NULL AND date >= ? ORDER BY date",
    )
    .bind(since ?? "0000-01-01")
    .all();
  return results.map((row) => ({
    date: String(row.date),
    bodyweightKg: Number(row.bodyweight_kg),
  }));
}

const isMuscleGroup = (value: unknown): value is MuscleGroup =>
  MUSCLE_GROUPS.some((group) => group === value);

/** Every exercise's group: the owner's choice where set, otherwise a guess from the name, marked as such. */
export async function loadMuscleGroups(db: SqlDatabase, exercises: string[]) {
  const { results } = await db
    .prepare("SELECT exercise_name, muscle_group FROM exercise_muscle_groups")
    .all();
  const chosen = new Map(
    results.flatMap((row) =>
      isMuscleGroup(row.muscle_group)
        ? [[String(row.exercise_name), row.muscle_group] as const]
        : [],
    ),
  );
  return exercises.map((exerciseName) => {
    const own = chosen.get(exerciseName);
    return own
      ? { exerciseName, muscleGroup: own, guessed: false }
      : {
          exerciseName,
          muscleGroup: guessMuscleGroup(exerciseName),
          guessed: true,
        };
  });
}

export async function saveMuscleGroup(
  db: SqlDatabase,
  exerciseName: string,
  muscleGroup: MuscleGroup,
): Promise<void> {
  await db
    .prepare(
      "INSERT OR REPLACE INTO exercise_muscle_groups (exercise_name, muscle_group) VALUES (?, ?)",
    )
    .bind(exerciseName, muscleGroup)
    .run();
}

export async function loadTargets(
  db: SqlDatabase,
): Promise<Record<MuscleGroup, TargetBand>> {
  const { results } = await db
    .prepare("SELECT muscle_group, min_sets, max_sets FROM muscle_targets")
    .all();
  const targets = { ...DEFAULT_TARGET_BANDS };
  for (const row of results) {
    if (isMuscleGroup(row.muscle_group))
      targets[row.muscle_group] = {
        minSets: Number(row.min_sets),
        maxSets: Number(row.max_sets),
      };
  }
  return targets;
}

export async function saveTarget(
  db: SqlDatabase,
  group: MuscleGroup,
  band: TargetBand,
): Promise<void> {
  await db
    .prepare(
      "INSERT OR REPLACE INTO muscle_targets (muscle_group, min_sets, max_sets) VALUES (?, ?, ?)",
    )
    .bind(group, band.minSets, band.maxSets)
    .run();
}
