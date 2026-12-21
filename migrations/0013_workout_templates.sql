-- What each LiftTrack workout plans (exercises and working sets), shown on the Plan tab.
CREATE TABLE workout_templates (
  workout_name TEXT PRIMARY KEY,
  exercises_json TEXT NOT NULL
);

-- When the app's own calendar event starts, so a changed usual time can move it.
ALTER TABLE calendar_workout_events ADD COLUMN start_utc TEXT;
