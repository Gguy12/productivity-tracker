import {
  CalendarCheck,
  CalendarPlus,
  Dumbbell,
  Gauge,
  HeartPulse,
  type LucideIcon,
} from "lucide-react";

export type TabId = "overview" | "lifts" | "heart" | "start" | "end";

export type Tab = {
  id: TabId;
  label: string;
  icon: LucideIcon;
};

export const TABS: readonly Tab[] = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "lifts", label: "Lifts", icon: Dumbbell },
  { id: "heart", label: "Heart", icon: HeartPulse },
  { id: "start", label: "Start", icon: CalendarPlus },
  { id: "end", label: "End", icon: CalendarCheck },
];

/** Opens Overview with the check-in focused. */
export const CHECKIN_HASH = "#checkin";

export function tabFromHash(hash: string): Tab {
  const id = hash === CHECKIN_HASH ? "overview" : hash.replace(/^#/, "");
  // TABS is a non-empty constant, so the first entry always exists.
  return TABS.find((tab) => tab.id === id) ?? (TABS[0] as Tab);
}
