import { CalendarCheck, CalendarPlus, Dumbbell, Gauge, HeartPulse, type LucideIcon } from "lucide-react";

export type Tab = {
  id: string;
  label: string;
  title: string;
  icon: LucideIcon;
  // Roadmap milestone that builds the screen, or null when it exists.
  milestone: number | null;
};

export const TABS: readonly Tab[] = [
  { id: "overview", label: "Overview", title: "Overview", icon: Gauge, milestone: null },
  { id: "lifts", label: "Lifts", title: "Lift progress", icon: Dumbbell, milestone: 5 },
  { id: "heart", label: "Heart", title: "Heart progress", icon: HeartPulse, milestone: 6 },
  { id: "start", label: "Start", title: "Week start", icon: CalendarPlus, milestone: 8 },
  { id: "end", label: "End", title: "Week end debrief", icon: CalendarCheck, milestone: 8 },
];

export function tabFromHash(hash: string): Tab {
  const id = hash.replace(/^#/, "");
  // TABS is a non-empty constant, so the first entry always exists.
  return TABS.find((tab) => tab.id === id) ?? (TABS[0] as Tab);
}
