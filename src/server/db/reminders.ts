import type { DateKey } from "../../core/dates";
import { DEFAULT_REMINDER_SETTINGS, reminderSettingsSchema, REMINDER_KINDS, type Reminder, type ReminderKind, type ReminderSettings } from "../../core/reminders";
import type { SqlDatabase } from "./sql";

export async function saveSubscription(db: SqlDatabase, endpoint: string, now: Date): Promise<void> {
  await db.prepare("INSERT OR IGNORE INTO push_subscriptions (endpoint, created_at_utc) VALUES (?, ?)").bind(endpoint, now.toISOString()).run();
}

export async function deleteSubscription(db: SqlDatabase, endpoint: string): Promise<void> {
  await db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(endpoint).run();
}

export async function loadSubscriptions(db: SqlDatabase): Promise<string[]> {
  const { results } = await db.prepare("SELECT endpoint FROM push_subscriptions").all();
  return results.map((row) => String(row.endpoint));
}

export async function loadReminderSettings(db: SqlDatabase): Promise<ReminderSettings> {
  const row = await db.prepare("SELECT settings_json FROM reminder_settings WHERE id = 1").first();
  if (!row) return DEFAULT_REMINDER_SETTINGS;
  // A kind added after the settings were saved starts on.
  return reminderSettingsSchema.parse({ ...DEFAULT_REMINDER_SETTINGS, ...(JSON.parse(String(row.settings_json)) as object) });
}

export async function saveReminderSettings(db: SqlDatabase, settings: ReminderSettings): Promise<void> {
  await db.prepare("INSERT OR REPLACE INTO reminder_settings (id, settings_json) VALUES (1, ?)").bind(JSON.stringify(settings)).run();
}

export async function loadSentKinds(db: SqlDatabase, date: DateKey): Promise<ReminderKind[]> {
  const { results } = await db.prepare("SELECT kind FROM reminders_sent WHERE date = ?").bind(date).all();
  return results.map((row) => String(row.kind)).filter((kind): kind is ReminderKind => (REMINDER_KINDS as readonly string[]).includes(kind));
}

export async function recordSent(db: SqlDatabase, reminders: Reminder[], now: Date): Promise<void> {
  const insert = db.prepare("INSERT OR IGNORE INTO reminders_sent (date, kind, title, body, url, sent_at_utc) VALUES (?, ?, ?, ?, ?, ?)");
  await db.batch(reminders.map((r) => insert.bind(r.date, r.kind, r.title, r.body, r.url, now.toISOString())));
}

/** Reminders sent on `date`, newest first: what a device shows when a push wakes it. */
export async function loadSent(db: SqlDatabase, date: DateKey): Promise<(Reminder & { sentAtUtc: string })[]> {
  const { results } = await db.prepare("SELECT * FROM reminders_sent WHERE date = ? ORDER BY sent_at_utc DESC").bind(date).all();
  return results.map((row) => ({
    kind: String(row.kind) as ReminderKind,
    date: String(row.date),
    title: String(row.title),
    body: String(row.body),
    url: String(row.url),
    sentAtUtc: String(row.sent_at_utc),
  }));
}
