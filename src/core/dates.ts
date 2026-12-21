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

export function weekdayOf(dateKey: DateKey): Weekday {
  if (!DATE_KEY_PATTERN.test(dateKey)) {
    throw new RangeError(`Not a YYYY-MM-DD date: ${dateKey}`);
  }
  // A date key has no time zone, so read it as UTC midnight to get its weekday.
  const weekday = WEEKDAYS[new Date(`${dateKey}T00:00:00Z`).getUTCDay()];
  if (weekday === undefined) {
    throw new RangeError(`Not a real date: ${dateKey}`);
  }
  return weekday;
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
