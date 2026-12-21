import { weekdayOf, type DateKey, type Weekday } from "./dates";
import type { Workout } from "./today";

export type WeeklyPlan = Partial<Record<Weekday, Workout>>;

export function workoutForDay(
  plan: WeeklyPlan,
  dateKey: DateKey,
): Workout | null {
  return plan[weekdayOf(dateKey)] ?? null;
}
