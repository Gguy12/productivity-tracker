-- The owner's own exercise-to-muscle-group list. Exercises not listed fall back to a guess from the name.
CREATE TABLE exercise_muscle_groups (
  exercise_name TEXT PRIMARY KEY,
  muscle_group TEXT NOT NULL CHECK (muscle_group IN ('chest', 'back', 'quads', 'hamstrings', 'delts', 'biceps', 'triceps', 'core'))
);

-- The owner's weekly working-set target per muscle group. Groups not listed use the app's default band.
CREATE TABLE muscle_targets (
  muscle_group TEXT PRIMARY KEY CHECK (muscle_group IN ('chest', 'back', 'quads', 'hamstrings', 'delts', 'biceps', 'triceps', 'core')),
  min_sets INTEGER NOT NULL CHECK (min_sets >= 0),
  max_sets INTEGER NOT NULL CHECK (max_sets >= min_sets)
);
