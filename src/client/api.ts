import { todayViewSchema, type TodayView } from "../core/today";

export async function fetchToday(): Promise<TodayView> {
  const response = await fetch("/api/v1/today");
  if (!response.ok) {
    throw new Error(`Today request failed with status ${response.status}`);
  }
  return todayViewSchema.parse(await response.json());
}
