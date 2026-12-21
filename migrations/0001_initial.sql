-- Dates named `date` or `week_start_date` are calendar days in the owner's time zone (YYYY-MM-DD).
-- Instants end in `_utc` and are ISO 8601 UTC strings. A NULL value means the data is missing.

CREATE TABLE daily_logs (
  date TEXT PRIMARY KEY,
  subjective_feel INTEGER CHECK (subjective_feel BETWEEN 1 AND 5),
  hrv_ms REAL,
  resting_hr_bpm INTEGER,
  sleep_duration_sec INTEGER,
  bodyweight_kg REAL,
  calories_kcal INTEGER,
  protein_g INTEGER,
  fuel_target_hit INTEGER CHECK (fuel_target_hit IN (0, 1)),
  morning_protocol_done INTEGER CHECK (morning_protocol_done IN (0, 1)),
  deep_work_blocks INTEGER CHECK (deep_work_blocks >= 0),
  updated_at_utc TEXT NOT NULL
);

CREATE TABLE lift_sets (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  workout_name TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  set_number INTEGER NOT NULL CHECK (set_number >= 1),
  set_type TEXT NOT NULL CHECK (set_type IN ('WARMUP', 'WORKING')),
  weight_kg REAL,
  reps INTEGER CHECK (reps >= 0),
  rpe REAL CHECK (rpe BETWEEN 1 AND 10),
  source TEXT NOT NULL,
  -- The same set imported twice replaces the first copy.
  UNIQUE (date, exercise_name, set_number)
);

CREATE TABLE cardio_sessions (
  id INTEGER PRIMARY KEY,
  -- Garmin and LiftTrack share activity ids, so one id means one activity.
  activity_id TEXT NOT NULL UNIQUE,
  date TEXT NOT NULL,
  started_at_utc TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('RUN', 'SWIM')),
  duration_sec INTEGER NOT NULL CHECK (duration_sec >= 0),
  distance_m REAL,
  avg_hr_bpm INTEGER,
  zone_1_2_sec INTEGER,
  zone_3_sec INTEGER,
  zone_4_5_sec INTEGER,
  -- Worked out at import from the split data, which is not kept.
  efficiency_factor REAL,
  aerobic_decoupling_pct REAL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  source TEXT NOT NULL
);

CREATE TABLE week_plans (
  week_start_date TEXT PRIMARY KEY,
  constraint_tags_json TEXT NOT NULL DEFAULT '[]',
  tight_days_note TEXT,
  big_rocks_json TEXT NOT NULL DEFAULT '[]',
  if_then_rules_json TEXT NOT NULL DEFAULT '[]',
  targets_json TEXT NOT NULL DEFAULT '{}',
  locked_at_utc TEXT
);

CREATE TABLE week_reviews (
  week_start_date TEXT PRIMARY KEY,
  energy_score INTEGER CHECK (energy_score BETWEEN 1 AND 5),
  training_score INTEGER CHECK (training_score BETWEEN 1 AND 5),
  focus_score INTEGER CHECK (focus_score BETWEEN 1 AND 5),
  diagnosis_text TEXT,
  rule_audits_json TEXT NOT NULL DEFAULT '[]',
  biggest_win TEXT,
  biggest_friction TEXT,
  next_week_upgrade TEXT,
  saved_at_utc TEXT
);

CREATE INDEX lift_sets_by_date ON lift_sets (date);
CREATE INDEX cardio_sessions_by_date ON cardio_sessions (date);
