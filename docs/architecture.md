# Architecture

```
Phone or browser -> Web app + API (Cloudflare) -> Database
                          |            ^
                   Google Calendar     |
                                garmin-sync (Python) <- Garmin
```

## Decisions (2026-12-21)

- **One web app instead of native apps:** one codebase for Android and iOS.
- **Website and API in one project:** one language, one deploy.
- **Cloudflare:** free plan covers site, API, database and scheduled jobs for one user. Limits checked 2026-12-21: Workers 100,000 requests a day and 10 ms CPU per request, 5 cron triggers per account; D1 5 million rows read and 100,000 written a day, 5 GB storage. The 10 ms CPU limit is the one to watch: keep heavy work in the sync job, not in requests.
- **Cloudflare tooling:** configured in `cloudflare.config.ts`, built with the Cloudflare Vite plugin v2 and deployed with the `cf` CLI. Wrangler cannot deploy v2 builds, so it is not used.
- **Python for Garmin only:** the best-known unofficial library is in Python.
- **Sign-in (owner's choice):** Sign in with Google, limited to one email. The app keeps no Google tokens for sign-in; a signed, HttpOnly cookie holds the session for 30 days.

## Integrations

Each service has an adapter that turns its data into our own types. Nothing else knows the service's format, so a broken or replaced service affects one folder.

- **Garmin:** unofficial, so it can break. The app must keep working with the last synced data and show its age. Where the job runs is open: Garmin may block cloud servers, so test that first. The fallback is the owner's PC.
- **Google Calendar:** ask for the smallest permission that works. While a Google project is in "Testing", logins can expire after 7 days, so plan for that.
- **LiftTrack:** the source for exercises, sets, reps and planned sessions. It has an official MCP server with login; whether this app may connect to it directly is not yet checked. Fallbacks: import LiftTrack's own CSV export (Profile, App and data, Export to CSV), import through Claude Code, or log sets in this app. A CSV import is safe to repeat: match sets by date, exercise and set number.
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
