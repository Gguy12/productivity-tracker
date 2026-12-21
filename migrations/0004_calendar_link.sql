-- The owner's Google Calendar link: one row at most. The refresh token is sealed with a key from SESSION_SECRET.
CREATE TABLE calendar_link (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  refresh_token_sealed TEXT NOT NULL,
  linked_at_utc TEXT NOT NULL
);
