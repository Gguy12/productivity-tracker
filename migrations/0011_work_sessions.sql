-- Kickoff: the week's deep work goal, titled deep work sessions and shallow tasks, as JSON.
ALTER TABLE week_plans ADD COLUMN work_json TEXT NOT NULL DEFAULT '{"deepGoal":"","deepSessions":[],"shallowTasks":[]}';

-- One timer run of a planned deep work session or shallow task. Title and length are copied from the plan when it
-- starts, so later plan edits don't rewrite history. review_json is the questionnaire answered after it ends.
CREATE TABLE work_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('deep', 'shallow')),
  week_start_date TEXT NOT NULL,
  item_id TEXT NOT NULL,
  title TEXT NOT NULL,
  planned_sec INTEGER NOT NULL,
  started_at_utc TEXT NOT NULL,
  ended_at_utc TEXT,
  review_json TEXT
);
CREATE INDEX work_sessions_by_week ON work_sessions (week_start_date);
