// Garmin sync job. Runs on the owner's PC (Garmin refuses tokens to many cloud servers), fetches the last few days
// from Garmin's official Personal API, and sends Garmin's JSON untouched to the app, which reads and checks it.
// Laps are the exception: Garmin's JSON has none, so they are read from each activity's original FIT file.
//
// Run: node garmin-sync/sync.ts   (Node 22.18 or newer runs TypeScript directly)
// With --if-due it first asks the app whether the gap the owner chose has passed, and stops if not, so the PC can run
// it every hour and the owner changes how often it syncs from the app.
// Needs in the environment: GARMIN_API_KEY, APP_URL (e.g. https://your-app.workers.dev), SYNC_TOKEN. Optional: SYNC_DAYS (default 7).
//
// The endpoint paths and answer shapes below were checked against a live account on 2026-12-21. The app answers with
// anything it could not read.

import { lapsFromActivityFile } from "./activity-file.ts";
import { garminToken, request } from "./request.ts";

const API = "https://personal.connectapi.garmin.com";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} before running the sync`);
  return value;
}

function dateKey(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

async function getJson(service: string, url: string, init: RequestInit): Promise<unknown> {
  return (await request(service, url, init)).json();
}

function asList(body: unknown, key?: string): unknown[] {
  if (Array.isArray(body)) return body;
  if (key && body && typeof body === "object" && Array.isArray((body as Record<string, unknown>)[key])) return (body as Record<string, unknown[]>)[key] ?? [];
  return body === null || body === undefined ? [] : [body];
}

// One activity's laps. A file that can't be read costs only that activity's drift and drill tags, so the sync goes on.
// Tried once: waiting out an outage for every activity could take hours, and the next sync reads the same days again.
async function lapsOf(activityId: string, headers: Record<string, string>): Promise<unknown[]> {
  try {
    const file = await request("Garmin", `${API}/download-service/files/activity/${activityId}`, { headers }, undefined, []);
    return lapsFromActivityFile(new Uint8Array(await file.arrayBuffer()));
  } catch (error) {
    console.error(`Laps of activity ${activityId} skipped:`, error instanceof Error ? error.message : error);
    return [];
  }
}

/** Whether the app wants a Garmin sync now, per the owner's chosen gap. */
async function syncIsDue(): Promise<boolean> {
  const answer = await getJson("The app", `${required("APP_URL")}/api/v1/sync/garmin/due`, { headers: { Authorization: `Bearer ${required("SYNC_TOKEN")}` } });
  return (answer as { due?: unknown }).due === true;
}

async function main() {
  if (process.argv.includes("--if-due") && !(await syncIsDue())) {
    console.log("Not due yet");
    return;
  }
  const days = Number(process.env.SYNC_DAYS ?? "7");
  const from = dateKey(days);
  const to = dateKey(0);
  const token = await garminToken(required("GARMIN_API_KEY"));
  const headers = { Authorization: `Bearer ${token}` };
  const get = (path: string) => getJson("Garmin", `${API}${path}`, { headers });

  const activityList = asList(await get(`/activitylist-service/activities/search/activities?startDate=${from}&endDate=${to}&limit=100`));
  const activities = [];
  for (const summary of activityList) {
    const id = String((summary as { activityId?: unknown }).activityId);
    activities.push({ summary, laps: await lapsOf(id, headers) });
  }

  const payload = {
    dailySummaries: asList(await get(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`), "data"),
    sleep: asList(await get(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`)),
    hrv: asList(await get(`/hrv-service/hrv/daily/${from}/${to}`), "hrvSummaries"),
    activities,
  };

  const result = await getJson("The app", `${required("APP_URL")}/api/v1/sync/garmin`, {
    method: "POST",
    headers: { Authorization: `Bearer ${required("SYNC_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  console.log("Synced:", JSON.stringify(result));
}

try {
  await main();
} catch (error) {
  // One line for the cron log; the reason is in the message.
  console.error("Garmin sync failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
