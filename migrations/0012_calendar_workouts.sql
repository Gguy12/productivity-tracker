-- LiftTrack workouts the app put in Google Calendar on its own, so each is added once and removed if LiftTrack drops it.
CREATE TABLE calendar_workout_events (
  workout_key TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  event_id TEXT NOT NULL
);
