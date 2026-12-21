// Garmin sync job. Runs on the owner's PC (Garmin refuses tokens to many cloud servers), fetches the last few days
// from Garmin's official Personal API, and sends Garmin's JSON untouched to the app, which reads and checks it.
//
// Run: node garmin-sync/sync.ts   (Node 22.18 or newer runs TypeScript directly)
// Needs in the environment: GARMIN_API_KEY, APP_URL (e.g. https://your-app.workers.dev), SYNC_TOKEN. Optional: SYNC_DAYS (default 7).
//
// The endpoint paths below come from Garmin's Personal API docs and early users' reports. They are confirmed on the
// first live run; the app answers with anything it could not read.

const TOKEN_URL = "https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token";
const API = "https://personal.connectapi.garmin.com";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} before running the sync`);
  return value;
}

function dateKey(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

async function getJson(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${init.method ?? "GET"} ${url} answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return response.json();
}

async function accessToken(apiKey: string): Promise<string> {
  const body = await getJson(TOKEN_URL, { method: "POST", headers: { Authorization: `ApiKey ${apiKey}` } });
  const token = (body as { access_token?: unknown }).access_token;
  if (typeof token !== "string") throw new Error("Garmin's token answer had no access_token");
  return token;
}

function asList(body: unknown, key?: string): unknown[] {
  if (Array.isArray(body)) return body;
  if (key && body && typeof body === "object" && Array.isArray((body as Record<string, unknown>)[key])) return (body as Record<string, unknown[]>)[key] ?? [];
  return body === null || body === undefined ? [] : [body];
}

async function main() {
  const days = Number(process.env.SYNC_DAYS ?? "7");
  const from = dateKey(days);
  const to = dateKey(0);
  const token = await accessToken(required("GARMIN_API_KEY"));
  const headers = { Authorization: `Bearer ${token}` };
  const get = (path: string) => getJson(`${API}${path}`, { headers });

  const activityList = asList(await get(`/activitylist-service/activities/search/activities?startDate=${from}&endDate=${to}&limit=100`));
  const activities = [];
  for (const summary of activityList) {
    const id = (summary as { activityId?: unknown }).activityId;
    const splits = await get(`/activity-service/activity/${String(id)}/splits`);
    activities.push({ summary, laps: asList(splits, "lapDTOs") });
  }

  const payload = {
    dailySummaries: asList(await get(`/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`)),
    sleep: asList(await get(`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`)),
    hrv: asList(await get(`/hrv-service/hrv/daily/${from}/${to}`), "hrvSummaries"),
    activities,
  };

  const result = await getJson(`${required("APP_URL")}/api/v1/sync/garmin`, {
    method: "POST",
    headers: { Authorization: `Bearer ${required("SYNC_TOKEN")}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  console.log("Synced:", JSON.stringify(result));
}

export {};
await main();
