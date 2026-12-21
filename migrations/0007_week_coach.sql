-- Week start: the day most likely to go wrong, and the shorter workout planned for it.
ALTER TABLE week_plans ADD COLUMN hardest_day TEXT;
ALTER TABLE week_plans ADD COLUMN backup_plan TEXT NOT NULL DEFAULT '';
-- Week end: each missed workout with the owner's reason, as JSON.
ALTER TABLE week_reviews ADD COLUMN misses_json TEXT NOT NULL DEFAULT '[]';
