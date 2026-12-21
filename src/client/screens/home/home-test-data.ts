import { vi } from "vitest";
import { addDays } from "../../../core/dates";
import type { HomeView } from "../../../core/home-view";
import { DEFAULT_TARGET_BANDS, type LiftSet } from "../../../core/lifts";
import { trendWeeks } from "../../../core/signals";

// Made-up data for screen tests that load /api/v1/home.
export const TODAY = "2026-12-24"; // a Thursday
const WEEKS = trendWeeks(TODAY);

const set = (date: string, workoutName = "Push"): LiftSet => ({
  date, workoutName, exerciseName: "Bench Press", setNumber: 1, setType: "WORKING", weightKg: 80, reps: 8, rpe: null,
});

export const EMPTY: HomeView = {
  today: TODAY, sets: [], sessions: [], days: [], scheduled: [], goals: [], muscleGroups: {},
  plan: null, muscleTargets: DEFAULT_TARGET_BANDS, deepWorkBlocksThisWeek: 0,
};

// 4 workouts a week for 10 weeks, then 1 a week: workouts are slipping. A goal of 4 every week.
export const SLIPPING: HomeView = {
  ...EMPTY,
  sets: WEEKS.flatMap((weekStart, w) => Array.from({ length: w < 10 ? 4 : 1 }, (_, d) => set(addDays(weekStart, d)))),
  goals: [...WEEKS, "2026-12-20"].map((weekStart) => ({ weekStart, goal: 4 })),
  scheduled: [
    { date: "2026-12-22", workoutName: "Legs" },
    { date: TODAY, workoutName: "Pull" },
  ],
};

export function serveHome(home: HomeView | "fail") {
  const fetchMock = vi.fn<typeof fetch>((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "/api/v1/home" && home !== "fail") return Promise.resolve(new Response(JSON.stringify(home)));
    return Promise.resolve(new Response("{}", { status: 500 }));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
