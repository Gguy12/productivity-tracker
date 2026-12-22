import type { LiftTrackSyncResult } from "../../core/lifttrack-view";
import { addDays, localDateKey, weekStartOf } from "../../core/dates";
import type { Bindings } from "../app";
import { signInSettings } from "../auth/settings";
import { seal, unseal } from "../auth/token-box";
import { recordSync, lastSyncedAt } from "../db/heart";
import { upsertSets } from "../db/lifts";
import { knownSessionIds, loadLiftTrackLink, saveSchedule, saveSession, saveWorkoutGoal, saveWorkoutTemplate, updateLiftTrackRefreshToken } from "../db/lifttrack";
import { discover, LiftTrackError, openMcp, refreshTokens } from "./lifttrack-client";
import { LIFTTRACK } from "../routes/heart";
import { readActivityList, readSchedule, readScheduledTemplates, readSession, readWeekGoal, readWeightUnit, readWorkoutTemplate } from "./lifttrack-payload";

// On the first sync, bring in enough history for 12-week trends.
const FIRST_SYNC_DAYS = 120;
// Later syncs look back a few days, in case a session was logged late.
const OVERLAP_DAYS = 3;
const SCHEDULE_DAYS = 14;
const MAX_ACTIVITIES = 100;


/** Pulls new sessions, what is scheduled and this week's goal from LiftTrack. Safe to run again: nothing is counted twice. */
export async function syncLiftTrack(env: Bindings, fetcher: typeof fetch, now: Date): Promise<LiftTrackSyncResult> {
  const settings = signInSettings(env);
  const link = await loadLiftTrackLink(env.DB);
  if (!settings || !link) return { status: "not-connected" };
  try {
    const refreshToken = await unseal(settings.sessionSecret, link.refreshTokenSealed);
    if (refreshToken === null) return { status: "expired", detail: "stored token can't be opened" };
    const tokens = await refreshTokens(fetcher, await discover(fetcher), link.clientId, refreshToken);
    // LiftTrack may hand out a new refresh token each time; the old one then stops working.
    if (tokens.refreshToken !== null) await updateLiftTrackRefreshToken(env.DB, await seal(settings.sessionSecret, tokens.refreshToken));

    const mcp = await openMcp(fetcher, tokens.accessToken);
    const timeZone = env.OWNER_TIME_ZONE;
    const today = localDateKey(now, timeZone);
    const lastSync = await lastSyncedAt(env.DB, LIFTTRACK);
    const from = lastSync === null ? addDays(today, -FIRST_SYNC_DAYS) : addDays(localDateKey(new Date(lastSync), timeZone), -OVERLAP_DAYS);

    const unit = readWeightUnit(await mcp.call("get_user_settings"));
    const sessions = readActivityList(await mcp.call("get_activities", { start_date: from, end_date: today, kinds: ["strength"], limit: MAX_ACTIVITIES }));
    const known = await knownSessionIds(env.DB);
    let newSessions = 0;
    for (const session of sessions.filter((s) => !known.has(s.activityId))) {
      const detail = readSession(await mcp.call("get_activity_detail", { activity_id: session.activityId }), timeZone, unit);
      await upsertSets(env.DB, detail.sets, "lifttrack");
      await saveSession(env.DB, session, detail.date, detail.targets);
      newSessions += 1;
    }

    const scheduleAnswer = await mcp.call("get_schedule", { days_ahead: SCHEDULE_DAYS });
    const scheduled = readSchedule(scheduleAnswer);
    await saveSchedule(env.DB, today, scheduled);
    for (const { workoutId } of readScheduledTemplates(scheduleAnswer)) {
      const template = readWorkoutTemplate(await mcp.call("get_workout_detail", { workout_id: workoutId }), unit);
      if (template) await saveWorkoutTemplate(env.DB, template.workoutName, template.exercises);
    }
    // LiftTrack's weeks start on Monday and the owner's on Sunday, so ask for its current week and keep the goal under the owner's.
    const goal = readWeekGoal(await mcp.call("get_weekly_training_status", { timezone: timeZone }));
    await saveWorkoutGoal(env.DB, weekStartOf(today), goal);
    await recordSync(env.DB, LIFTTRACK, now);
    return { status: "synced", newSessions, scheduled: scheduled.length };
  } catch (error) {
    if (error instanceof LiftTrackError) return { status: error.problem, detail: error.message };
    // A changed answer format: report it, never guess.
    if (error instanceof Error) return { status: "failed", detail: error.message.slice(0, 300) };
    throw error;
  }
}
