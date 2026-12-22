# Setup

`npm run dev` needs no accounts: it runs on made-up data with sign-in turned off. A deployed app always needs sign-in.

## Deploy your own copy

Everything runs on Cloudflare's free plan: one Worker serves the website and the API, and one D1 database holds the data. You need Node 22.18 or newer, a free Cloudflare account and a Google account.

1. Clone the repo and run `npm install`. Check it works locally with `npm run dev`.
2. Sign in to Cloudflare from the terminal: `npx cf auth login`.
3. Create the database: `npx cf d1 create --name productivity-tracker`. Note the database id it prints.
4. Apply the tables: `npx cf d1 migrations apply <database id>`.
5. In `cloudflare.config.ts`, set `OWNER_TIME_ZONE` to your time zone (an IANA name such as `Europe/London`). Days, weeks and check-ins are counted in it.
6. Deploy once with `npm run deploy` to get your app's address (`https://productivity-tracker.<your subdomain>.workers.dev`).
7. Create the Google sign-in client (next section) with that address.
8. Set the five secrets (table below), each with `npx cf workers secrets update <NAME> --worker productivity-tracker --text "<value>"`. They are stored only at Cloudflare; never put them in a file in the repo.
9. Open the app on your phone and choose **Install** (Android) or **Share → Add to Home Screen** (iOS). On desktop, use the install icon in the address bar.

After a code change, run `npm run deploy` again. When a change adds a file to `migrations/`, apply it first (step 4).

After each deploy, run `npm run check:live` with `APP_URL` and `SYNC_TOKEN` set (the same two the Garmin job uses). It makes the live app pull LiftTrack and read the calendar once, and fails with the reason if a service refuses. The tests in CI use stand-ins and never call the real services, so this is the only check that they accept the new version.

Keyboard on desktop: `1` to `5` switch tabs, `C` jumps to the check-in. Light mode and the narrow sidebar are switched in the sidebar and remembered on each device.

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
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | The key pair for reminders (Web Push). Make one with the command below. Changing it means turning reminders on again on each device. |

Make the reminder keys (Node 22 or later), then set each printed value as a secret:

```sh
node -e 'crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign"]).then(async(k)=>{console.log("VAPID_PUBLIC_KEY="+Buffer.from(await crypto.subtle.exportKey("raw",k.publicKey)).toString("base64url"));console.log("VAPID_PRIVATE_KEY="+(await crypto.subtle.exportKey("jwk",k.privateKey)).d)})'
```

Until the first four are set, the sign-in button answers that sign-in is not set up.

## Reminders

Turn them on under Account, on each device. The server checks every hour and sends: weigh in at 08:00 (until you log a weight), a workout missed yesterday at 09:00, Week end on Friday at 14:00 and Week start on Sunday at 18:00, in `OWNER_TIME_ZONE`. A push carries no text; the app's service worker fetches it after login, so nothing personal passes through the push services. On iPhone, reminders work only after adding the app to the Home Screen.

## LiftTrack (automatic)

On the Account screen, press **Connect LiftTrack** and approve the app in LiftTrack. The app registers itself with LiftTrack's server (no key to copy), keeps a sealed refresh token, and pulls new strength sessions, their planned sets, the schedule and the weekly goal every 3 hours. The first pull brings 120 days of history. **Sync now** pulls at once; **Disconnect** forgets the link. The CSV import on the Lifts tab still works as a backup.

## Garmin sync

The sync job (`garmin-sync/sync.ts`) runs on the owner's PC, because Garmin refuses tokens to many cloud servers. It pulls the last 7 days from Garmin's official Personal API and sends Garmin's JSON to `POST /api/v1/sync/garmin`. The app reads it and answers with how many days and sessions it stored and anything it could not read.

1. In Garmin Connect on the web, create a Personal API key (personal use, free).
2. Run `npm install` once in the project folder (the job reads lap data from Garmin's activity files with Garmin's FIT SDK). Then run it with Node 22.18 or newer, with `GARMIN_API_KEY`, `APP_URL` and `SYNC_TOKEN` set: `node garmin-sync/sync.ts`. `SYNC_DAYS` changes how far back it looks.
3. Schedule `node garmin-sync/sync.ts --if-due` every hour (Task Scheduler on Windows, cron elsewhere, for example `0 * * * *`). With `--if-due` it asks `GET /api/v1/sync/garmin/due` first and stops unless the gap set in Account, Update times, has passed. When Garmin or the app is down it tries 3 more times over about 8 minutes, and the next hourly run tries again.

The endpoint paths and field names were checked against a live account on 2026-12-21. If Garmin changes them, the app's answer lists what it could not read under `skipped`; fix `src/server/garmin/garmin-payload.ts` or the paths in the job.

## Database

Tables are created by the numbered SQL files in `migrations/`. `npm run dev` applies them to the local database. Before a deploy, apply them to the real database with `cf d1 migrations apply <database id>`.
