-- Devices that turned reminders on. The endpoint is the push service's address for one device; it is a credential,
-- so it is never exported.
CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  created_at_utc TEXT NOT NULL
);

-- Which reminders are on. One row at most; no row means all on.
CREATE TABLE reminder_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  settings_json TEXT NOT NULL
);

-- Reminders already sent, one per kind and day, with the text the device shows when the push wakes it.
CREATE TABLE reminders_sent (
  date TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  sent_at_utc TEXT NOT NULL,
  PRIMARY KEY (date, kind)
);
