import { CalendarDays, House, TrendingUp, type LucideIcon } from "lucide-react";

export type TabId = "home" | "trends" | "week";

export type Tab = {
  id: TabId;
  label: string;
  icon: LucideIcon;
};

export const TABS: readonly Tab[] = [
  { id: "home", label: "Home", icon: House },
  { id: "trends", label: "Trends", icon: TrendingUp },
  { id: "week", label: "Week", icon: CalendarDays },
];

/** Opens Home with the check-in focused. */
export const CHECKIN_HASH = "#checkin";
/** Week start and Week end are two parts of the Week tab, each with its own address. */
export const WEEK_START_HASH = "#start";
export const WEEK_END_HASH = "#end";

// Addresses from before the 3-tab layout still open the tab that now holds their screen.
const ALIASES: Record<string, TabId> = { checkin: "home", overview: "home", lifts: "trends", heart: "trends", start: "week", end: "week" };

export function tabFromHash(hash: string): Tab {
  const name = hash.replace(/^#/, "");
  const id = ALIASES[name] ?? name;
  // TABS is a non-empty constant, so the first entry always exists.
  return TABS.find((tab) => tab.id === id) ?? (TABS[0] as Tab);
}
