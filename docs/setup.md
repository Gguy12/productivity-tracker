# Setup

`npm run dev` needs no accounts: it runs on made-up data with sign-in turned off. A deployed app always needs sign-in.

## Sign-in with Google (once, before the first deploy)

Only one Google account, `OWNER_EMAIL`, can open the app. The app asks Google for the email address and nothing else.

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project, for example "productivity-tracker".
2. Go to **APIs & Services → OAuth consent screen** (now called **Google Auth Platform**). Choose **External**, fill in the app name and your email, and add your own Google account as a test user.
3. Go to **Clients → Create client**. Type: **Web application**. Under **Authorized redirect URIs** add `https://<your app's address>/api/v1/auth/google/callback`.
4. Copy the client ID and client secret.

Sign-in only asks for the email address, so Google needs no review for it. The Calendar milestone will ask for more later.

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
