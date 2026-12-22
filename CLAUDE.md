# Productivity Tracker

A personal telemetry dashboard (working title APEX-OS) for training, bulking, recovery and deep work. It combines Garmin, Google Calendar and lifting data, shows progress, and says what to do next. One owner per install; others can clone it and run their own.

**Status:** milestones 1 to 10 built (foundation; Google sign-in and database; daily check-in; week start and end; Lifts tab; Garmin sync and Heart tab; Overview cards; Calendar; install and polish). Deployed. Now rebuilding around consistency: Home, Trends, Week and Productivity tabs, LiftTrack pulled automatically. See `docs/roadmap.md`.

## Working with the owner

- The owner is a low-level engineer, new to web development. Make the technical choices, and explain them in a sentence or two of plain language.
- Ask only about product behavior, money, privacy, or anything hard to undo.
- Keep replies short.

## Stack

- One installable web app (PWA) for Android, iOS and desktop. No native app.
- TypeScript (strict), React, Vite, Tailwind CSS.
- Hono API on Cloudflare Workers, D1 (SQLite) database. The website and API deploy together, on the free plan.
- Cloudflare setup lives in `cloudflare.config.ts` (Vite plugin v2 and the `cf` CLI; Wrangler is not used).
- Zod checks all outside data. Vitest for unit and API tests, Playwright for browser tests.
- `garmin-sync/`: small TypeScript job, run on the owner's PC, that fetches Garmin data and sends it to the API.

## Layout

- `src/core/`: training math and rules. Pure functions: no network, database, React, or reading the clock.
- `src/server/`: API, database, and one adapter per outside service.
- `src/client/`: screens and components.
- `garmin-sync/`: Garmin sync job (Node runs the TypeScript directly).
- `tests/e2e/`: browser tests. Other tests sit beside the file they test.

`client` and `server` may import `core`. `core` imports neither. `client` reaches `server` only through the API.

## Commands

- `npm run dev`: run locally with fake data
- `npm test -- <file>`: run one test file
- `npm run check`: types, lint and all unit and API tests
- `npm run e2e`: browser tests
- `npm run deploy`: build and deploy to Cloudflare (needs `cf` login)
- `npm run check:live`: after every deploy, real LiftTrack and Calendar calls (needs `APP_URL` and `SYNC_TOKEN`; a deploy isn't done until it passes)

## Test first

1. Write a test for the behavior and see it fail for the right reason.
2. Write the least code that passes.
3. Clean up with tests green.

- Every bug fix starts with a test that reproduces the bug.
- Test behavior, not implementation. Cover empty, missing, late and wrong data.
- Tests never call real services or use real personal data. Use made-up fixtures and a fixed clock.
- Never skip, delete or loosen a test to get a pass. If a test is wrong, say why before changing it.
- Done means `npm run check` passes, plus `npm run e2e` if a screen or user flow changed. Report failures honestly.

## Clean code

- Pick the simplest thing that works. No code for imagined needs.
- Small functions with one job, and names that say what they mean. Put units in names: `weightKg`, `durationSec`.
- No `any`, no silent `catch`, no dead code, no copied logic.
- Comments explain why, not what.
- Add a dependency only when it clearly beats a little code, and say why in the PR.
- Store times in UTC. Work out days and weeks in the owner's time zone.

## Safety

- The repo is public. Never commit keys, tokens, or real health, training or calendar data. Personal files go in `/data/`, which Git ignores.
- Secrets stay on the server and are never sent to the browser or logged.
- Every API route requires login unless it is listed as public in one place.
- Calendar changes happen only after the owner confirms that exact change. The one exception is the owner's own switch for adding LiftTrack workouts automatically, which only adds, moves and removes the app's own events.
- Advice shows the numbers behind it. Missing data is shown as missing, never guessed.

## Git

- Branch from `master` and open a small PR with one purpose. Merge only when the owner says so.

## Save tokens

- Search first, then read only the parts of files you need.
- While working, run only the related test file. Run the full check once at the end.
- Keep command output short: show failures, not passing logs.
- Do not use subagents or workflows unless asked.
- Do one roadmap item per session. At the end, update its status in `docs/roadmap.md` so the next session can start fresh.
- Keep this file under 120 lines. Put details in the files below.

## Read only when relevant

- `docs/product.md`: what the app does and why
- `docs/architecture.md`: integrations, data, future watch app
- `docs/roadmap.md`: what is next
- `docs/setup.md`: Google sign-in, secrets and database setup
- `.claude/rules/`: UI and test rules, loaded automatically for matching files
