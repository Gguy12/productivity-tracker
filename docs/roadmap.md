# Roadmap

One milestone per session where possible. Each ends tested and usable. The boxes under each milestone list every part of the spec (`docs/product.md`) it must deliver, so nothing from the spec is dropped. A milestone is done when all its boxes are ticked.

## Why this order

- Things the owner types in (check-in, week start, week end) come before synced data, because they need no outside service and are useful from day one.
- Each data source (LiftTrack, Garmin) comes with the tab that shows it, so its numbers can be checked on screen right away.
- Overview's cards and charts come after both sources exist, because they combine all of them.
- Until a source exists, its numbers show as missing, never as made up.

## Milestones

1. [x] **Foundation:** app skeleton, theme, demo data, commands, and tests on every PR
2. [x] **Connection check:** Garmin Personal API live-tested from the owner's PC on 2026-12-21 (decision in `docs/architecture.md`); LiftTrack through its MCP server or CSV.
3. [x] **Login and database**
   - [x] Owner-only login (Sign in with Google, one allowed account); `DEMO_MODE` is on only in `npm run dev`
   - [x] Tables: daily logs (feel, HRV, resting HR, sleep, weight, calories, protein, morning protocol, deep work blocks), lift sets, cardio sessions, week plans, week reviews
   - [x] Export and delete all data
4. [x] **Daily check-in (Overview top strip)**
   - [x] Feel 1 to 5 in one tap; HRV and resting HR stay blurred until then
   - [x] Status badge: push, auto-regulate or rest, with the numbers behind it
   - [x] Keystones: morning protocol, fuel target hit, deep work blocks (done; planned count comes with week start), body weight input
   - [x] Whole check-in under 15 seconds; works offline and syncs later
5. [x] **Week start and week end**
   - [x] Shared wizard: one 720 px column, 4-step progress bar, elapsed timer with target
   - [x] Start 1: friction chips and a line on tight days
   - [x] Start 2: exactly 3 big rocks (work or study, training and fuel, personal)
   - [x] Start 3: at most 2 if-then rules (obstacle, if, then)
   - [x] Start 4: targets pre-filled from last week, then lock the week; last week's system upgrade shown on top
   - [x] End 1: automatic scorecard (lifts and records, muscle groups under target, Zone 2 versus harder minutes, efficiency and drift, 7-day weight and change, calorie compliance, HRV against baseline, keystone %, big rocks done). Parts whose data comes later show as missing.
   - [x] End 2: energy, training quality and focus 1 to 5, plus a short diagnosis
   - [x] End 3: keep, tweak or drop each rule; win, friction, one system upgrade
   - [x] End 4: save, and copy as Markdown with YAML front matter for Obsidian
   - [x] Both work offline on the phone and sync later
6. [x] **Lifts tab and LiftTrack import**
   - [x] Import from LiftTrack by CSV (pick or drop the file); safe to repeat (date, exercise, set number)
   - [ ] Import through the LiftTrack connection (MCP with OAuth), so no CSV export is needed
   - [x] Exercise-to-muscle-group list, editable by the owner
   - [x] Anchor lift chart: Epley e1RM over time, filter pills, tooltip with top set (weight × reps @ RPE), PR badges, absolute or per-body-weight toggle
   - [x] Bulk efficiency: 7-day body weight against a combined strength index
   - [x] Working sets (RPE 7+) per muscle group in the last 7 days, against the owner's target bands; grey, blue, amber
   - [x] Recent sessions table; a row opens to every set
   - [x] Timeframe 4W, 12W, 6M, All
7. [x] **Garmin sync and Heart tab**
   - [x] Sync job pulls sleep, HRV, resting HR, runs and swims, including the split data drift needs; app shows data age
   - [x] Live test with the owner's Garmin key: token, activities, daily summaries, sleep, HRV and activity files all answer
   - [ ] Schedule the job on the owner's PC (after the app is deployed)
   - [x] Match activities that are in both LiftTrack and Garmin; never count one twice; flag impossible values
   - [x] Efficiency factor on Zone 2 runs over 25 min, dots plus 4-week trend
   - [x] Cardiac drift on steady runs over 30 min, 5% line, green or amber, lifting-day tag
   - [x] Weekly intensity split with the easy-share (80/20) badge
   - [x] HRV (7-day rolling, personal baseline band) and resting HR over 30 days; flag 2+ days below baseline
   - [x] Swim: distance, pace per 100 m, drill tags. Milestone ladder: longest run, longest swim, monthly aerobic volume
   - [x] Filters: sport (all, run, swim) and timeframe (4W, 12W, 6M, 1Y)
8. [x] **Overview cards and analytics**
   - [x] 4 lead-versus-lag cards (lean bulk, strength velocity, aerobic engine, deep work), each with its lead bar and a 14-day sparkline
   - [x] Hybrid load timeline: 14 days of hard sets and cardio load, HRV line in its band, interference dot after heavy legs plus a run
   - [x] This week's focus: the 3 big rocks (checkable) and the if-then rules
   - [x] 12-week consistency map with toggleable rows (lifts, cardio, morning protocol, calories, deep work)
9. [x] **Calendar:** read events, suggest workouts, add them only after the owner confirms the exact change
10. [x] **Install and polish** (except the owner's own deploy)
    - [x] Install on Android and iOS (manifest, service worker)
    - [x] Keyboard shortcuts: 1 to 5 switch tabs, C opens the check-in
    - [x] Week-over-week history in Week end
    - [x] Collapsible desktop sidebar with sync status at the bottom; optional light mode
    - [x] Setup guide for people who clone it (`docs/setup.md`, "Deploy your own copy")
    - [ ] Deploy the owner's copy to Cloudflare: needs the owner's Cloudflare login and Google client

Later: full calorie logging, AI summaries, Strava, Garmin watch app.

## Notes from finished milestones

- **1 Foundation (2026-12-21):** app shell with the 5-tab navigation (bottom bar on phones, sidebar on desktop) in the PRD look. Overview shows today's session, last night's recovery and data age on demo data; the other tabs say which milestone builds them. API at `/api/v1`; `/health` is the only public route (`src/server/public-routes.ts`). Every other route answers 401 unless `DEMO_MODE` is `"true"`, which it is for now; milestone 3 must turn it off once login exists. Not deployed yet.
- **3 Login and database (2026-12-21):** Sign in with Google, limited to `OWNER_EMAIL`; a signed cookie keeps a device signed in for 30 days. Setup steps and secrets are in `docs/setup.md`. Tables are in `migrations/0001_initial.sql`. Server code takes a small `SqlDatabase` interface (`src/server/db/sql.ts`), so API tests run against a real in-memory SQLite with the same migrations (`src/server/testing/test-database.ts`). Account screen (`#account`): export as JSON, delete all after typing DELETE, sign out. Not deployed yet: needs the Google client and secrets first.
- **4 Daily check-in (2026-12-21):** top of Overview (`CheckInStrip`). Status rule in `src/core/readiness.ts`: one warning sign means auto-regulate, two mean rest. Signs: feel 2 or less, 7-day HRV more than 7% under its 30-day mean, resting HR 5+ bpm over its 30-day mean. Needs 3 HRV readings in 7 days and 10 in 30, otherwise the number shows as missing. API: `GET /api/v1/checkin/today`, `PUT /api/v1/checkin/:date` (partial, today or earlier). Offline: changes wait in `localStorage` (`checkin-outbox.ts`) and are sent when back online. HRV and resting HR stay missing until the Garmin sync (milestone 7); demo mode shows made-up ones. The fuel target number and planned deep work blocks come from the week plan (milestone 5).
- **5 Week start and week end (2026-12-21):** both tabs are 4-step wizards (`components/Wizard.tsx`) with a timer. Rules, scorecard and Markdown are in `src/core/week.ts`. Week start plans the coming week from Saturday on, otherwise this week. Week end reviews last week on Monday, otherwise this week. API: `GET /api/v1/weeks/current`, `GET|PUT /api/v1/weeks/:monday/plan` and `/review` (whole documents; a locked plan needs 3 rocks and complete rules). Edits save as you type, through a `localStorage` outbox (`week-sync.ts`, generic `outbox.ts`), and the last answers are cached for offline use. The scorecard shows lifts and cardio as missing until milestones 6 and 7 add them. Primary buttons now use dark text on purple for AA contrast.
- **6 Lifts tab (2026-12-21):** LiftTrack CSV import (`src/server/lifttrack/csv.ts`; needs date, exercise_name, reps, weight; lb becomes kg) upserts into `lift_sets`, so a repeat import changes nothing. Math in `src/core/lifts.ts`: Epley e1RM from the best working set per day, per-kg uses the 7-day median body weight, muscle volume counts RPE 7+ sets in the last 7 days. Muscle groups are guessed from the exercise name until the owner sets one (`exercise_muscle_groups`); target bands start generic and are editable (`muscle_targets`). Charts use `components/LineChart.tsx` (one axis, crosshair, table view). Direct LiftTrack connection is not built yet.
- **7 Garmin sync and Heart tab (2026-12-21):** `garmin-sync/sync.ts` (TypeScript, owner's PC) forwards Garmin JSON to `POST /api/v1/sync/garmin`, which checks `SYNC_TOKEN`. `src/server/garmin/garmin-payload.ts` is the only place that knows Garmin's format; efficiency and drift are worked out there from laps, and laps are not kept. Sessions are keyed by activity id, so a repeat sync changes nothing; Garmin writes only its own columns in `daily_logs`. Math in `src/core/heart.ts`: steady = 80% of time in zones 1–2; impossible sessions are listed and kept out of charts. `sync_runs` holds the last sync time. Live test (2026-12-21) fixed three things: the token comes as plain text, daily summaries sit under `data`, and laps come from the activity's FIT file (`garmin-sync/activity-file.ts`), sent as FIT SDK lap messages. LiftTrack runs are not imported, so no double counting can happen yet; when they are, match on activity id.
- **8 Overview cards and analytics (2026-12-21):** `GET /api/v1/overview` returns about 4 months of days, sets, sessions, muscle groups and this week's plan; `src/core/overview.ts` works out the cards on the screen. Choices: lean bulk lead is calorie-target days this week; aerobic lead is Zone 2 minutes against the 4 weeks before; deep work counts blocks (no hours are logged). Interference: sets have only a date, so a run the day after 6+ hard quad or hamstring sets stands in for "12 to 24 hours after heavy legs". Big rocks tick from Overview through the week plan route. The consistency map counts done days per week, no streaks.
- **9 Calendar (2026-12-21):** on Week start once the week is locked. `src/core/calendar.ts` places what is left of the week's lifting and cardio targets: lifts 75 min, never on back-to-back days; cardio 45 min, on non-lifting days first; 06:00–21:00 local, on the half hour, 15 min clear of events. Adding takes two taps on the exact event ("Add…" then "Add this event"); the API also refuses anything not marked confirmed, in the past or over 3 hours. Google adapter: `src/server/google/google-calendar.ts`; routes: `src/server/routes/calendar.ts`. Weekends suggest only for the current week, while Week start plans the next one.
- **10 Install and polish (2026-12-21):** `public/manifest.webmanifest` and `public/sw.js` make it installable. The worker keeps the app shell for offline use: pages are network first, built files cache first, `/api` is never cached; bump `CACHE` in `sw.js` to drop old files. It registers only in production builds. Shortcuts live in `src/client/shortcuts.ts` and ignore keys typed in fields or held with Ctrl, Alt or Cmd; `#checkin` is Overview with the feel score focused. Light mode is a `[data-theme="light"]` block in `theme.css`; the choice and the narrow sidebar are kept in `localStorage`. `GET /api/v1/sync/status` gives the last Garmin sync and LiftTrack import; `GET /api/v1/weeks/history` gives the 8 weeks before the current one, and the Week end table hides weeks with nothing logged.
- **Redesign step 1, LiftTrack automatic pull (2026-12-21):** owner approved a consistency-first redesign (plan: Home / Trends / Week tabs, signals for slipping and exceptional, reminders, questionnaires as the engine). Step 1 adds `src/server/lifttrack/` (OAuth + MCP client, payload adapter, sync), `routes/lifttrack.ts`, migration `0005_lifttrack.sql` (`lifttrack_link`, `lift_sessions`, `lift_targets`, `scheduled_workouts`, `workout_goals`), a 3-hourly cron in `src/server/index.ts`, and a LiftTrack card on Account. Not yet live-tested against LiftTrack from the Worker.
- **Redesign step 2, Home and 3 tabs (2026-12-21):** tabs are now Home, Trends (Lifts + Heart) and Week (start/end); old addresses still open the right tab. `src/core/signals.ts` judges each weekly trend against the owner's own 6 weeks before the last 2 (not enough data under 3 usual weeks), and body weight by its lean-bulk rate. `GET /api/v1/home` replaces `/overview`; the Overview analytics, the Today demo card and deep work on the daily check-in are removed. Moving a missed workout is shown as a suggestion only; the action comes with reminders (step 3).
- **Redesign step 3, reminders (2026-12-21):** Web Push without a payload (`src/server/push/web-push.ts`, VAPID signed with WebCrypto, no dependency). Hourly cron runs `src/server/reminders/run-reminders.ts`; rules and times in `src/core/reminders.ts`. Migration `0006_reminders.sql`. The service worker fetches `/api/v1/reminders/sent` when woken. Settings and the per-device switch are on Account. Needs the `VAPID_*` secrets. Moving a missed workout is still a suggestion; no button yet.
- **Redesign step 4, weekly questionnaires around the numbers (2026-12-21):** Week end gains a Misses step (pre-filled with the week's missed workouts; one reason each from `MISS_REASONS`) and a "One change for next week" with an idea for the top reason; the scorecard shows workouts done/goal and misses. Week start shows last week's numbers, miss reasons given 2+ times in 8 weeks, a hardest day with a backup workout, and a realistic lifting-session target (`src/core/week-coach.ts`). Migration `0007_week_coach.sql`. `src/server/db/training.ts` loads the training inputs for Home and the week routes.
- **Redesign step 6, research additions (2026-12-21):** from a review of lean-bulk, habit and check-in research. Body weight is judged against a 0.1–0.5% per week band ("barely gaining" under it, "too fast" over it). The 3 most-trained lifts get a weekly best estimated 1RM signal. Home adds a "don't miss twice" note when last week was under goal. Week end asks stress outside training (1–5) and pain or niggles, and its scorecard shows average Garmin sleep (missing when there is none). Migration `0008_week_end_checks.sql`. A sleep trend on Home and a daily protein tick wait for the owner's approval.
- **Batch 2 step 1, Sunday weeks, Kickoff and Wrap-Up (2026-12-21):** the owner's weeks run Sunday to Saturday (`weekStartOf` in `src/core/dates.ts`); migration `0009_sunday_weeks.sql` moves saved weeks from their Monday to the Sunday before. Week start and Week end are now Kickoff (`#kickoff`, offered from Friday; reminder Saturday 20:00) and Wrap-Up (`#wrapup`, Friday to Sunday). Old addresses still work. Morning protocol, fuel target and the calorie target are removed from the check-in, the week plan and the scorecard; their database columns are left unused.
- **Batch 2 step 2, Home focus list (2026-12-21):** Home is the check-in, "Focus on" (`src/core/focus.ts`: goals behind pace, open big rocks from Wednesday, muscle groups under band counting every working set because LiftTrack sends no RPE, body weight off pace, no Kickoff), this week, get back on track and planned against done. The Slipping and Exceptional trend cards moved to Trends (`ChangesScreen.tsx`). `/api/v1/home` also returns this week's plan targets and rocks, the muscle bands and deep work blocks so far.
- **Batch 2 step 3, Trends tabs (2026-12-21):** Trends shows one section at a time, Changes (`#trends`), Lifts (`#lifts`) or Heart (`#heart`), switched at the top like the Week tab (`TrendsScreen.tsx`).
- **Batch 2 step 4, update on open and update times (2026-12-21):** the app calls `POST /api/v1/sync/refresh` when it opens (so also right after signing in), which pulls LiftTrack unless it was pulled in the last 15 minutes; Home shows a small line with how old LiftTrack and Garmin data are (`UpdateNote`, `refresh.tsx`). Account has Update times (`ScheduleCard`): LiftTrack and Garmin every 1 to 24 hours and each reminder's hour (and day for Wrap-Up and Kickoff), stored in `schedule_settings` (migration `0010_schedule.sql`, rules in `src/core/schedule.ts`). The Garmin job on the PC runs hourly with `--if-due` and asks `GET /api/v1/sync/garmin/due`.
- **Batch 2 step 7, place reminders (2026-12-21):** in Account, Update times, each reminder can come "Near a place" instead of at its hour (weekly ones keep their day). The place is coordinates pasted from Google Maps (press and hold, or a full link with @lat,lng or !3d!4d) or the phone's current position, saved in `schedule.reminderPlaces` (`src/core/places.ts`). While the app is open, `useArrivalReminders` (`src/client/arrival.ts`) watches the position and, within 1 km, calls `POST /api/v1/reminders/arrived`, which runs the normal reminder rules for that one reminder and pushes it. Web apps can't watch position in the background, and the position never leaves the phone. Short maps.app.goo.gl links are not read: they often carry no coordinates.
- **Batch 2 step 6, Productivity tab (2026-12-21):** a fourth tab (`#productivity`, `ProductivityScreen.tsx`). Kickoff has a Deep and shallow work step (`KickoffWork.tsx`): goal, titled deep sessions and shallow tasks with ids, stored in `week_plans.work_json`; the deep work target follows the session count. Timers are rows in `work_sessions` (migration `0011_work_sessions.sql`), rules in `src/core/work.ts`, API in `routes/work.ts` (`GET /api/v1/work`, `POST /work/sessions`, `/finish`, `PUT /review`, `DELETE` for a running timer). Finished deep sessions add to `deepWorkBlocks` on Home and in the scorecard.
- **Batch 2 step 5, 7-day week (2026-12-21):** the Week tab opens on Days (`#week`, `WeekBoard.tsx`), built from `GET /api/v1/week/board?week=` (`src/core/week-board.ts`). Free slots come from `freeSlot` in `src/core/calendar.ts` and are offered only for today or later with the calendar connected. `DELETE /api/v1/calendar/events/:id` removes only events tagged as added by the app (`deleteAppEvent`), after `{confirmed: true}`.
