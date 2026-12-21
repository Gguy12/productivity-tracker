# Architecture

```
Phone or browser -> Web app + API (Cloudflare) -> Database
                          |            ^
                   Google Calendar     |
                                garmin-sync (owner's PC) <- Garmin
```

## Decisions (2026-12-21)

- **One web app instead of native apps:** one codebase for Android and iOS.
- **Website and API in one project:** one language, one deploy.
- **Cloudflare:** free plan covers site, API, database and scheduled jobs for one user. Limits checked 2026-12-21: Workers 100,000 requests a day and 10 ms CPU per request, 5 cron triggers per account; D1 5 million rows read and 100,000 written a day, 5 GB storage. The 10 ms CPU limit is the one to watch: keep heavy work in the sync job, not in requests.
- **Cloudflare tooling:** configured in `cloudflare.config.ts`, built with the Cloudflare Vite plugin v2 and deployed with the `cf` CLI. Wrangler cannot deploy v2 builds, so it is not used.
- **Garmin sync in TypeScript on the owner's PC:** Garmin's official Personal API is plain HTTPS, so no Python library is needed. The job only fetches and forwards Garmin's JSON; the app's adapter (`src/server/garmin/`) reads it, so the job could later move to a Worker cron unchanged in logic.
- **Sign-in (owner's choice):** Sign in with Google, limited to one email. The app keeps no Google tokens for sign-in; a signed, HttpOnly cookie holds the session for 30 days.

## Integrations

Each service has an adapter that turns its data into our own types. Nothing else knows the service's format, so a broken or replaced service affects one folder.

- **Garmin:** official Personal API with the owner's key, confirmed working from the owner's PC on 2026-12-21. Since early December 2026 its token endpoint refuses many cloud servers, so the job runs there. Laps are not in Garmin's JSON (the splits path answers 404), so the job reads them from each activity's original FIT file with Garmin's FIT SDK (`@garmin/fitsdk`). The app keeps working with the last synced data and shows its age. Items in an unexpected shape are reported back as skipped, never guessed.
- **Google Calendar (owner's choice, 2026-12-21):** scope `calendar.events.owned`: the app reads events in the owner's own calendars to find free time and adds a workout to the main calendar only after the owner confirms that exact event. The refresh token is sealed in D1 (`calendar_link`), never exported, and revoked on disconnect or delete-all. All-day events and events marked "free" don't block time. In "Testing" mode Google ends the link after 7 days; the app shows "Connect again".
- **LiftTrack:** the source for exercises, sets, reps and planned sessions. It has an official MCP server with login; whether this app may connect to it directly is not yet checked. Fallbacks: import LiftTrack's own CSV export (Profile, App and data, Export to CSV), import through Claude Code, or log sets in this app. A CSV import is safe to repeat: match sets by date, exercise and set number.
- **LiftTrack:** no REST API; the app talks to LiftTrack's MCP server (`https://mcp.lifttrackapp.com/`) with OAuth (dynamic client registration + PKCE + refresh token) from the Worker. A cron trigger (`cloudflare.config.ts`) runs the pull every 3 hours. All knowledge of LiftTrack's answer shapes is in `src/server/lifttrack/lifttrack-payload.ts`. LiftTrack only shows the schedule from today on, so `scheduled_workouts` keeps each day as last seen; a past scheduled day with no session is a miss.
- **One source per fact:** LiftTrack for lifting; Garmin for sleep, recovery and cardio. LiftTrack activities also appear in Garmin, so match them by activity ID and never count one twice.
- **Suspect data:** flag impossible values, such as a sprint pace on an easy run, instead of using them in trends.

## Data

- Imports are safe to repeat: the same record never appears twice.
- Database changes are numbered migrations, never manual edits.
- The owner can export and delete all their data.

## Future Garmin watch app

Garmin watch apps are written in Monkey C with Connect IQ, separately from this code. To keep that possible:

- Logic stays in `core` and the API, never only in the screens.
- The API is versioned (`/api/v1`) and returns plain JSON.
- Watch endpoints will need small responses and their own revocable login.

It will live in `watch/`. Do not build any of it yet.

## For people who clone it

Setup comes from `.env.example` and the README. Nothing about the owner is hard-coded, and a demo mode runs on fake data without any accounts.
