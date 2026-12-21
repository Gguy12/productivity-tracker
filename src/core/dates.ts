export type DateKey = string; // "YYYY-MM-DD" in the owner's time zone

export const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The calendar day an instant falls on in the given IANA time zone. */
export function localDateKey(instant: Date, timeZone: string): DateKey {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    instant,
  );
}

/** The hour (0 to 23) an instant falls on in the given IANA time zone. */
export function localHour(instant: Date, timeZone: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(instant));
}

export function weekdayOf(dateKey: DateKey): Weekday {
  const weekday = WEEKDAYS[utcMidnight(dateKey).getUTCDay()];
  if (weekday === undefined) {
    throw new RangeError(`Not a real date: ${dateKey}`);
  }
  return weekday;
}

// A date key has no time zone, so read it as UTC midnight to do calendar math on it.
function utcMidnight(dateKey: DateKey): Date {
  if (!DATE_KEY_PATTERN.test(dateKey)) {
    throw new RangeError(`Not a YYYY-MM-DD date: ${dateKey}`);
  }
  return new Date(`${dateKey}T00:00:00Z`);
}

/** ISO 8601 week number (weeks start Monday; week 1 holds the year's first Thursday). */
export function isoWeekOf(dateKey: DateKey): number {
  const day = utcMidnight(dateKey);
  const mondayBasedWeekday = (day.getUTCDay() + 6) % 7;
  const thursday = new Date(day);
  thursday.setUTCDate(day.getUTCDate() - mondayBasedWeekday + 3);
  // The week belongs to the year its Thursday falls in.
  const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  const msPerDay = 24 * 3600 * 1000;
  return 1 + Math.floor((thursday.getTime() - yearStart) / msPerDay / 7);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

/** The date key `days` calendar days after (or before, if negative) the given one. */
export function addDays(dateKey: DateKey, days: number): DateKey {
  const day = utcMidnight(dateKey);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** True for a real calendar day written as YYYY-MM-DD (so "2026-02-30" is false). */
export function isDateKey(text: string): boolean {
  if (!DATE_KEY_PATTERN.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00Z`))) return false;
  return addDays(text, 0) === text;
}

/** The Monday that starts the ISO week holding this day. */
export function mondayOf(dateKey: DateKey): DateKey {
  const mondayBasedWeekday = (utcMidnight(dateKey).getUTCDay() + 6) % 7;
  return addDays(dateKey, -mondayBasedWeekday);
}
