# Setup

`npm run dev` needs no accounts: it runs on made-up data with sign-in turned off. A deployed app always needs sign-in.

## Sign-in with Google (once, before the first deploy)

Only one Google account, `OWNER_EMAIL`, can open the app. The app asks Google for the email address and nothing else.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, for example "productivity-tracker".
2. Go to **APIs & Services → OAuth consent screen** (now called **Google Auth Platform**). Choose **External**, fill in the app name and your email, and add your own Google account as a test user.
3. Go to **Clients → Create client**. Type: **Web application**. Under **Authorized redirect URIs** add `https://<your app's address>/api/v1/auth/google/callback`.
4. Copy the client ID and client secret.

Sign-in only asks for the email address, so Google needs no review for it.

## Google Calendar (optional)

The Week start tab can suggest workout times around your events and add one to your main calendar after you confirm that exact event. It uses the same Google client:

1. In Google Cloud, **APIs & Services → Library**: enable the **Google Calendar API**.
2. In **Data access** (scopes), add `https://www.googleapis.com/auth/calendar.events.owned` (see, add and change events in calendars you own).
3. In the client from step 3 above, add a second redirect URI: `https://<your app's address>/api/v1/auth/google/calendar/callback`.
4. In the app, lock this week's plan, then press **Connect Google Calendar**.

While the Google project is in "Testing", Google ends the calendar link after 7 days; the app then asks you to connect again. Publishing the app to "In production" removes that limit, but this scope is sensitive, so Google shows an "unverified app" warning you can click through for your own account. The refresh token is stored sealed with a key from `SESSION_SECRET`; changing that secret means connecting again. **Disconnect calendar** and **Delete all data** both revoke the app's access at Google.

## Secrets

Set these as Worker secrets in Cloudflare, never in a file in this repo:

| Secret | What it is |
| --- | --- |
| `OWNER_EMAIL` | The Google account allowed in |
| `GOOGLE_CLIENT_ID` | From step 4 |
| `GOOGLE_CLIENT_SECRET` | From step 4 |
| `SESSION_SECRET` | 32 or more random characters. Changing it signs out every device. |
| `SYNC_TOKEN` | 32 or more random characters, shared with the Garmin sync job. Without it every sync is refused. |

Until the first four are set, the sign-in button answers that sign-in is not set up.

## Garmin sync

The sync job (`garmin-sync/sync.ts`) runs on the owner's PC, because Garmin refuses tokens to many cloud servers. It pulls the last 7 days from Garmin's official Personal API and sends Garmin's JSON to `POST /api/v1/sync/garmin`. The app reads it and answers with how many days and sessions it stored and anything it could not read.

1. In Garmin Connect on the web, create a Personal API key (personal use, free).
2. Run it with Node 22.18 or newer, with `GARMIN_API_KEY`, `APP_URL` and `SYNC_TOKEN` set: `node garmin-sync/sync.ts`. `SYNC_DAYS` changes how far back it looks.
3. Schedule it once or twice a day (Task Scheduler on Windows, cron elsewhere).

The Garmin endpoint paths and field names are not yet checked against a live account. On the first run, look at `skipped` in the answer and fix `src/server/garmin/garmin-payload.ts` or the paths in the job.

## Database

Tables are created by the numbered SQL files in `migrations/`. `npm run dev` applies them to the local database. Before a deploy, apply them to the real database with `cf d1 migrations apply <database id>`.
