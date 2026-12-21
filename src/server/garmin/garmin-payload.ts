import { z } from "zod";
import { localDateKey, type DateKey } from "../../core/dates";
import {
  decouplingPct,
  efficiencyFactor,
  type CardioSession,
  type Lap,
  type Sport,
} from "../../core/heart";

// The sync job on the owner's PC sends Garmin's own JSON untouched, so all knowledge of Garmin's format lives here.
// Field names follow Garmin Connect's JSON as returned by the Personal API. They are checked on the first live sync;
// anything that doesn't match is reported back as skipped, never guessed.

const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const maybeNumber = z
  .number()
  .nullish()
  .transform((v) => v ?? null);

const dailySummarySchema = z.object({
  calendarDate,
  restingHeartRate: maybeNumber,
});
const sleepSchema = z.object({
  dailySleepDTO: z.object({ calendarDate, sleepTimeSeconds: maybeNumber }),
});
const hrvSchema = z.object({ calendarDate, lastNightAvg: maybeNumber });

const activitySchema = z.object({
  activityId: z.union([z.number(), z.string()]).transform(String),
  activityType: z.object({ typeKey: z.string() }),
  // Garmin writes UTC as "YYYY-MM-DD HH:MM:SS" with no zone marker.
  startTimeGMT: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  duration: z.number().nonnegative(),
  distance: maybeNumber,
  averageHR: maybeNumber,
  hrTimeInZone_1: maybeNumber,
  hrTimeInZone_2: maybeNumber,
  hrTimeInZone_3: maybeNumber,
  hrTimeInZone_4: maybeNumber,
  hrTimeInZone_5: maybeNumber,
});
const lapSchema = z.object({
  duration: z.number().nonnegative(),
  distance: maybeNumber,
  averageHR: maybeNumber,
  swimStroke: z.string().nullish(),
});

export const garminPayloadSchema = z.object({
  dailySummaries: z.array(z.unknown()).default([]),
  sleep: z.array(z.unknown()).default([]),
  hrv: z.array(z.unknown()).default([]),
  activities: z
    .array(
      z.object({
        summary: z.unknown(),
        laps: z.array(z.unknown()).default([]),
      }),
    )
    .default([]),
});
export type GarminPayload = z.infer<typeof garminPayloadSchema>;

export type RecoveryDay = {
  date: DateKey;
  hrvMs?: number | null;
  restingHrBpm?: number | null;
  sleepDurationSec?: number | null;
};
export type Skipped = { kind: string; reason: string };
export type SyncedSession = CardioSession & { startedAtUtc: string };
export type GarminImport = {
  days: RecoveryDay[];
  sessions: SyncedSession[];
  otherSports: number;
  skipped: Skipped[];
};

function sportOf(typeKey: string): Sport | null {
  if (typeKey.includes("running")) return "RUN";
  if (typeKey.includes("swimming")) return "SWIM";
  return null;
}

function reasonOf(error: z.ZodError): string {
  const issue = error.issues[0];
  return issue
    ? `${issue.path.join(".") || "item"}: ${issue.message}`
    : "Unreadable";
}

function sessionFrom(
  summary: z.infer<typeof activitySchema>,
  sport: Sport,
  rawLaps: unknown[],
  timeZone: string,
): SyncedSession {
  const laps = rawLaps
    .map((lap) => lapSchema.safeParse(lap))
    .flatMap((r) => (r.success ? [r.data] : []));
  const lapsForDrift: Lap[] = laps.map((lap) => ({
    durationSec: lap.duration,
    distanceM: lap.distance,
    avgHrBpm: lap.averageHR,
  }));
  const zoneSec = [
    summary.hrTimeInZone_1,
    summary.hrTimeInZone_2,
    summary.hrTimeInZone_3,
    summary.hrTimeInZone_4,
    summary.hrTimeInZone_5,
  ];
  // No zone at all means the watch had no heart rate; otherwise a missing zone is time not spent there.
  const hasZones = zoneSec.some((sec) => sec !== null);
  const zone = (...indexes: number[]) =>
    hasZones
      ? Math.round(indexes.reduce((sum, i) => sum + (zoneSec[i] ?? 0), 0))
      : null;
  const startedAtUtc = `${summary.startTimeGMT.replace(" ", "T")}Z`;
  return {
    activityId: summary.activityId,
    startedAtUtc,
    date: localDateKey(new Date(startedAtUtc), timeZone),
    sport,
    durationSec: Math.round(summary.duration),
    distanceM: summary.distance,
    avgHrBpm: summary.averageHR === null ? null : Math.round(summary.averageHR),
    zone12Sec: zone(0, 1),
    zone3Sec: zone(2),
    zone45Sec: zone(3, 4),
    efficiencyFactor:
      sport === "RUN"
        ? efficiencyFactor(
            summary.distance,
            summary.duration,
            summary.averageHR,
          )
        : null,
    decouplingPct: sport === "RUN" ? decouplingPct(lapsForDrift) : null,
    tags:
      sport === "SWIM" && laps.some((lap) => lap.swimStroke === "DRILL")
        ? ["drill"]
        : [],
  };
}

/** Turns what the sync job sent into recovery days and runs and swims. Items in an unexpected shape are listed in `skipped`. */
export function readGarminPayload(
  payload: GarminPayload,
  timeZone: string,
): GarminImport {
  const skipped: Skipped[] = [];
  const days = new Map<DateKey, RecoveryDay>();
  const addDay = (date: DateKey, values: Omit<RecoveryDay, "date">) => {
    days.set(date, { ...days.get(date), date, ...values });
  };
  const each = <T>(
    kind: string,
    items: unknown[],
    schema: z.ZodType<T>,
    use: (item: T) => void,
  ) => {
    for (const item of items) {
      const parsed = schema.safeParse(item);
      if (parsed.success) use(parsed.data);
      else skipped.push({ kind, reason: reasonOf(parsed.error) });
    }
  };

  each("daily summary", payload.dailySummaries, dailySummarySchema, (d) => {
    addDay(d.calendarDate, { restingHrBpm: d.restingHeartRate });
  });
  each("sleep", payload.sleep, sleepSchema, (s) => {
    addDay(s.dailySleepDTO.calendarDate, {
      sleepDurationSec: s.dailySleepDTO.sleepTimeSeconds,
    });
  });
  each("hrv", payload.hrv, hrvSchema, (h) => {
    addDay(h.calendarDate, { hrvMs: h.lastNightAvg });
  });

  const sessions: SyncedSession[] = [];
  let otherSports = 0;
  for (const activity of payload.activities) {
    const parsed = activitySchema.safeParse(activity.summary);
    if (!parsed.success) {
      skipped.push({ kind: "activity", reason: reasonOf(parsed.error) });
      continue;
    }
    const sport = sportOf(parsed.data.activityType.typeKey);
    if (sport === null) otherSports += 1;
    else
      sessions.push(sessionFrom(parsed.data, sport, activity.laps, timeZone));
  }
  return { days: [...days.values()], sessions, otherSports, skipped };
}
