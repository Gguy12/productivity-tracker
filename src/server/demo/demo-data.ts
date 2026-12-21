import type { WeeklyPlan } from "../../core/plan";
import type { RecoveryBaseline } from "../../core/readiness";
import type { Recovery } from "../../core/today";

// Made-up data for demo mode and local development. Not anyone's real training.
export const DEMO_PLAN: WeeklyPlan = {
  sunday: {
    name: "Lower body strength",
    exercises: [
      { name: "Back squat", sets: 4, reps: 6, weightKg: 80 },
      { name: "Romanian deadlift", sets: 3, reps: 8, weightKg: 70 },
      { name: "Walking lunge", sets: 3, reps: 10, weightKg: 16 },
    ],
  },
  monday: {
    name: "Upper body strength",
    exercises: [
      { name: "Bench press", sets: 4, reps: 6, weightKg: 70 },
      { name: "Barbell row", sets: 4, reps: 8, weightKg: 60 },
      { name: "Pull-up", sets: 3, reps: 8, weightKg: null },
    ],
  },
  tuesday: { name: "Easy run, 40 min", exercises: [] },
  wednesday: {
    name: "Full body strength",
    exercises: [
      { name: "Deadlift", sets: 3, reps: 5, weightKg: 100 },
      { name: "Overhead press", sets: 3, reps: 8, weightKg: 40 },
    ],
  },
  thursday: { name: "Swim, 1500 m", exercises: [] },
  saturday: { name: "Long run, 70 min", exercises: [] },
};

export const DEMO_RECOVERY: Recovery = {
  sleepDurationSec: 7 * 3600 + 20 * 60,
  restingHeartRateBpm: 52,
};

export const DEMO_SYNC_AGE_SEC = 2 * 3600;

export const DEMO_RECOVERY_BASELINE: RecoveryBaseline = {
  hrv7dMs: 58,
  hrvBaselineMs: 62,
  restingHrBpm: 52,
  restingHrBaselineBpm: 51,
};
