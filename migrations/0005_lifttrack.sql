-- The owner's LiftTrack link: one row at most. LiftTrack registered this app as a client; the refresh token is sealed
-- with a key from SESSION_SECRET.
CREATE TABLE lifttrack_link (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  client_id TEXT NOT NULL,
  refresh_token_sealed TEXT NOT NULL,
  linked_at_utc TEXT NOT NULL
);

-- One row per finished strength session, so workouts done can be counted even when two share a day.
CREATE TABLE lift_sessions (
  activity_id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  workout_name TEXT NOT NULL,
  started_at_utc TEXT NOT NULL,
  duration_min INTEGER CHECK (duration_min >= 0)
);
CREATE INDEX lift_sessions_by_date ON lift_sessions (date);

-- The sets the program prescribed for a finished session, to compare with what was done.
CREATE TABLE lift_targets (
  date TEXT NOT NULL,
  workout_name TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  set_number INTEGER NOT NULL CHECK (set_number >= 1),
  weight_kg REAL,
  reps INTEGER CHECK (reps >= 0),
  PRIMARY KEY (date, exercise_name, set_number)
);

-- What LiftTrack had scheduled for each day. LiftTrack shows only today onward, so the app keeps each day as it was
-- last seen; a past day with no session was missed.
CREATE TABLE scheduled_workouts (
  date TEXT NOT NULL,
  workout_name TEXT NOT NULL,
  PRIMARY KEY (date, workout_name)
);

-- The owner's weekly workout goal in LiftTrack, per week (Monday date).
CREATE TABLE workout_goals (
  week_start TEXT PRIMARY KEY,
  goal INTEGER NOT NULL CHECK (goal >= 0)
);
