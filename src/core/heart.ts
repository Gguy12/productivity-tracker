import { z } from "zod";
import { addDays, mondayOf, type DateKey } from "./dates";
import { recoveryBaselineFor, type DailyRecovery } from "./readiness";

export const SPORTS = ["RUN", "SWIM"] as const;
export type Sport = (typeof SPORTS)[number];

export const cardioSessionSchema = z.object({
  activityId: z.string(),
  date: z.string(),
  sport: z.enum(SPORTS),
  durationSec: z.number().nonnegative(),
  distanceM: z.number().nonnegative().nullable(),
  avgHrBpm: z.number().positive().nullable(),
  zone12Sec: z.number().nonnegative().nullable(),
  zone3Sec: z.number().nonnegative().nullable(),
  zone45Sec: z.number().nonnegative().nullable(),
  efficiencyFactor: z.number().nullable(),
  decouplingPct: z.number().nullable(),
  tags: z.array(z.string()),
});
export type CardioSession = z.infer<typeof cardioSessionSchema>;

export type Lap = {
  durationSec: number;
  distanceM: number | null;
  avgHrBpm: number | null;
};

/** The PRD's rules: efficiency on steady runs over 25 min, drift on steady runs over 30 min, a 5% drift line. */
export const EFFICIENCY_MIN_SEC = 25 * 60;
export const DRIFT_MIN_SEC = 30 * 60;
export const DRIFT_LIMIT_PCT = 5;
export const EASY_SHARE_TARGET_PCT = 80;
// A run counts as steady when at least this share of its time is in zones 1 and 2.
const STEADY_ZONE_SHARE = 0.8;
const TREND_WINDOW_DAYS = 28;
const HRV_BAND_PCT = 7;

const round = (value: number, places: number) =>
  Math.round(value * 10 ** places) / 10 ** places;

/** Metres per minute per heartbeat (Friel's efficiency factor). Higher means more speed for the same effort. */
export function efficiencyFactor(
  distanceM: number | null,
  durationSec: number,
  avgHrBpm: number | null,
): number | null {
  if (
    distanceM === null ||
    avgHrBpm === null ||
    durationSec <= 0 ||
    distanceM <= 0
  )
    return null;
  return distanceM / (durationSec / 60) / avgHrBpm;
}

type Half = { durationSec: number; distanceM: number; heartbeats: number };

function addLapPart(
  half: Half,
  lap: Lap & { distanceM: number; avgHrBpm: number },
  share: number,
): Half {
  return {
    durationSec: half.durationSec + lap.durationSec * share,
    distanceM: half.distanceM + lap.distanceM * share,
    heartbeats: half.heartbeats + lap.avgHrBpm * lap.durationSec * share,
  };
}

/**
 * Cardiac drift: how much the efficiency factor falls from the first half of a run to the second, in percent.
 * A lap that crosses halfway is split by time, assuming it was even.
 */
export function decouplingPct(laps: Lap[]): number | null {
  if (laps.length < 2) return null;
  const complete = laps.filter(
    (lap): lap is Lap & { distanceM: number; avgHrBpm: number } =>
      lap.distanceM !== null && lap.avgHrBpm !== null,
  );
  if (complete.length !== laps.length) return null;
  const halfwaySec =
    complete.reduce((sum, lap) => sum + lap.durationSec, 0) / 2;
  let first: Half = { durationSec: 0, distanceM: 0, heartbeats: 0 };
  let second: Half = { durationSec: 0, distanceM: 0, heartbeats: 0 };
  let elapsedSec = 0;
  for (const lap of complete) {
    const firstShare =
      lap.durationSec === 0
        ? 0
        : Math.min(1, Math.max(0, (halfwaySec - elapsedSec) / lap.durationSec));
    first = addLapPart(first, lap, firstShare);
    second = addLapPart(second, lap, 1 - firstShare);
    elapsedSec += lap.durationSec;
  }
  const efOf = (half: Half) =>
    efficiencyFactor(
      half.distanceM,
      half.durationSec,
      half.heartbeats / half.durationSec,
    );
  const ef1 = efOf(first);
  const ef2 = efOf(second);
  if (ef1 === null || ef2 === null) return null;
  return round(((ef1 - ef2) / ef1) * 100, 1);
}

/** A run at least minSec long with most of its time in zones 1 and 2. Missing zone data means not steady. */
export function isSteadyRun(session: CardioSession, minSec: number): boolean {
  if (
    session.sport !== "RUN" ||
    session.durationSec < minSec ||
    session.zone12Sec === null
  )
    return false;
  return session.zone12Sec / session.durationSec >= STEADY_ZONE_SHARE;
}

function formatMinSec(totalSec: number): string {
  const whole = Math.round(totalSec);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** Why a session can't be right (a watch glitch or a wrong sport), or an empty list. Flagged sessions stay out of the charts. */
export function impossibleReasons(session: CardioSession): string[] {
  const reasons: string[] = [];
  if (
    session.avgHrBpm !== null &&
    (session.avgHrBpm < 30 || session.avgHrBpm > 230)
  ) {
    reasons.push(`Average heart rate ${session.avgHrBpm} bpm`);
  }
  if (session.durationSec > 12 * 3600)
    reasons.push(`Lasted ${round(session.durationSec / 3600, 1)} hours`);
  if (
    session.distanceM !== null &&
    session.distanceM > 0 &&
    session.durationSec > 0
  ) {
    // Faster than world records, with some room.
    if (
      session.sport === "RUN" &&
      session.distanceM / session.durationSec > 7
    ) {
      reasons.push(
        `Pace ${formatMinSec(session.durationSec / (session.distanceM / 1000))} per km`,
      );
    }
    const swimPaceSec = swimPaceSecPer100m(
      session.durationSec,
      session.distanceM,
    );
    if (session.sport === "SWIM" && swimPaceSec !== null && swimPaceSec < 40)
      reasons.push(`Pace ${formatMinSec(swimPaceSec)} per 100 m`);
  }
  return reasons;
}

export type EfficiencyPoint = {
  activityId: string;
  date: DateKey;
  efficiencyFactor: number;
  trend: number;
};

/** Efficiency of each steady run, with the average of the steady runs in the 4 weeks up to it. */
export function efficiencyTrend(sessions: CardioSession[]): EfficiencyPoint[] {
  const steady = sessions
    .filter(
      (s) => isSteadyRun(s, EFFICIENCY_MIN_SEC) && s.efficiencyFactor !== null,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return steady.map((session) => {
    const from = addDays(session.date, -(TREND_WINDOW_DAYS - 1));
    const window = steady
      .filter((s) => s.date >= from && s.date <= session.date)
      .map((s) => s.efficiencyFactor ?? 0);
    const trend = window.reduce((sum, ef) => sum + ef, 0) / window.length;
    return {
      activityId: session.activityId,
      date: session.date,
      efficiencyFactor: session.efficiencyFactor ?? 0,
      trend: round(trend, 2),
    };
  });
}

export type WeekIntensity = {
  weekStart: DateKey;
  easyMin: number;
  middleMin: number;
  hardMin: number;
  easySharePct: number;
};

/** Minutes in easy (zones 1–2), middle (zone 3) and hard (zones 4–5) per Monday week. Sessions without zone data are left out. */
export function weeklyIntensity(sessions: CardioSession[]): WeekIntensity[] {
  const weeks = new Map<
    DateKey,
    { easySec: number; middleSec: number; hardSec: number }
  >();
  for (const s of sessions) {
    if (s.zone12Sec === null || s.zone3Sec === null || s.zone45Sec === null)
      continue;
    const key = mondayOf(s.date);
    const week = weeks.get(key) ?? { easySec: 0, middleSec: 0, hardSec: 0 };
    weeks.set(key, {
      easySec: week.easySec + s.zone12Sec,
      middleSec: week.middleSec + s.zone3Sec,
      hardSec: week.hardSec + s.zone45Sec,
    });
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, w]) => {
      const totalSec = w.easySec + w.middleSec + w.hardSec;
      return {
        weekStart,
        easyMin: Math.round(w.easySec / 60),
        middleMin: Math.round(w.middleSec / 60),
        hardMin: Math.round(w.hardSec / 60),
        easySharePct:
          totalSec === 0 ? 0 : round((w.easySec / totalSec) * 100, 1),
      };
    });
}

export type RecoveryPoint = {
  date: DateKey;
  hrvMs: number | null;
  hrv7dMs: number | null;
  bandLowMs: number | null;
  bandHighMs: number | null;
  restingHrBpm: number | null;
  restingHrBaselineBpm: number | null;
};

/** One point per day for the last `days` days: 7-day HRV, a ±7% band around its 30-day baseline, and resting HR. */
export function hrvRecovery(
  history: DailyRecovery[],
  today: DateKey,
  days: number,
): RecoveryPoint[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1);
    const baseline = recoveryBaselineFor(history, date);
    const day = history.find((d) => d.date === date);
    const base = baseline.hrvBaselineMs;
    return {
      date,
      hrvMs: day?.hrvMs ?? null,
      hrv7dMs: baseline.hrv7dMs === null ? null : round(baseline.hrv7dMs, 1),
      bandLowMs:
        base === null ? null : round(base * (1 - HRV_BAND_PCT / 100), 1),
      bandHighMs:
        base === null ? null : round(base * (1 + HRV_BAND_PCT / 100), 1),
      restingHrBpm: day?.restingHrBpm ?? null,
      restingHrBaselineBpm:
        baseline.restingHrBaselineBpm === null
          ? null
          : round(baseline.restingHrBaselineBpm, 1),
    };
  });
}

/** Runs of 2 or more days in a row where the 7-day HRV sits under the band: a sign recovery is falling behind. */
export function daysBelowBand(points: RecoveryPoint[]): DateKey[][] {
  const streaks: DateKey[][] = [];
  let current: DateKey[] = [];
  for (const p of points) {
    if (p.hrv7dMs !== null && p.bandLowMs !== null && p.hrv7dMs < p.bandLowMs) {
      current.push(p.date);
      continue;
    }
    if (current.length >= 2) streaks.push(current);
    current = [];
  }
  if (current.length >= 2) streaks.push(current);
  return streaks;
}

export function swimPaceSecPer100m(
  durationSec: number,
  distanceM: number | null,
): number | null {
  if (distanceM === null || distanceM <= 0) return null;
  return round(durationSec / (distanceM / 100), 1);
}

export type Longest = { date: DateKey; distanceM: number };
export type AerobicMilestones = {
  longestRun: Longest | null;
  longestSwim: Longest | null;
  monthlyMinutes: { month: string; minutes: number }[];
};

function longestOf(sessions: CardioSession[], sport: Sport): Longest | null {
  return sessions
    .filter((s) => s.sport === sport && s.distanceM !== null)
    .reduce<Longest | null>(
      (best, s) =>
        best === null || (s.distanceM ?? 0) > best.distanceM
          ? { date: s.date, distanceM: s.distanceM ?? 0 }
          : best,
      null,
    );
}

/** Longest run, longest swim, and aerobic minutes per month, for the long-term milestone ladder. */
export function aerobicMilestones(
  sessions: CardioSession[],
): AerobicMilestones {
  const byMonth = new Map<string, number>();
  for (const s of sessions)
    byMonth.set(
      s.date.slice(0, 7),
      (byMonth.get(s.date.slice(0, 7)) ?? 0) + s.durationSec,
    );
  return {
    longestRun: longestOf(sessions, "RUN"),
    longestSwim: longestOf(sessions, "SWIM"),
    monthlyMinutes: [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, sec]) => ({ month, minutes: Math.round(sec / 60) })),
  };
}
