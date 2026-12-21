import type { SqlDatabase } from "./sql";

export async function saveCalendarLink(
  db: SqlDatabase,
  refreshTokenSealed: string,
  now: Date,
): Promise<void> {
  await db
    .prepare(
      "INSERT OR REPLACE INTO calendar_link (id, refresh_token_sealed, linked_at_utc) VALUES (1, ?, ?)",
    )
    .bind(refreshTokenSealed, now.toISOString())
    .run();
}

export async function loadCalendarLink(
  db: SqlDatabase,
): Promise<{ refreshTokenSealed: string; linkedAtUtc: string } | null> {
  const row = await db
    .prepare(
      "SELECT refresh_token_sealed, linked_at_utc FROM calendar_link WHERE id = 1",
    )
    .first();
  return row
    ? {
        refreshTokenSealed: String(row.refresh_token_sealed),
        linkedAtUtc: String(row.linked_at_utc),
      }
    : null;
}

export async function deleteCalendarLink(db: SqlDatabase): Promise<void> {
  await db.prepare("DELETE FROM calendar_link").run();
}
