export function formatAge(ageSec: number): string {
  const ageMin = Math.floor(ageSec / 60);
  if (ageMin < 60) return plural(Math.max(ageMin, 0), "minute");
  const ageHours = Math.floor(ageMin / 60);
  if (ageHours < 24) return plural(ageHours, "hour");
  return plural(Math.floor(ageHours / 24), "day");
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** "Mon, Dec 21, 2026" for a YYYY-MM-DD key. */
export function formatDayLabel(dateKey: string): string {
  // The key is already the owner's local day, so format it in UTC to avoid shifting it.
  return new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${dateKey}T00:00:00Z`),
  );
}

/** "Dec 14" for a YYYY-MM-DD key, for chart labels. */
export function formatShortDay(dateKey: string): string {
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${dateKey}T00:00:00Z`));
}

/** "Tue, Dec 22" for a YYYY-MM-DD key. */
export function formatWeekday(dateKey: string): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${dateKey}T00:00:00Z`));
}
