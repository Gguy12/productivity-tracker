-- When things update and when reminders come, as the owner set them. One row at most; no row means the defaults.
CREATE TABLE schedule_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  schedule_json TEXT NOT NULL
);
