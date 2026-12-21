-- When each outside source last sent data, so screens can show how old their numbers are.
CREATE TABLE sync_runs (
  source TEXT PRIMARY KEY,
  synced_at_utc TEXT NOT NULL
);
