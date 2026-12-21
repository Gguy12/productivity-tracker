# Roadmap

One item per session where possible. Each ends tested and usable.

1. [x] **Foundation:** app skeleton, theme, demo data, commands, and tests on every PR
2. [ ] **Connection check:** prove where the Garmin sync can run, and whether the app can connect to LiftTrack
3. [ ] **Login and database:** owner-only access, export and delete; tables for daily check-ins, lift sets, cardio sessions, week plans and week reviews
4. [ ] **Overview check-in:** feel-first readiness, keystone check-ins, and the 4 lead-versus-lag cards
5. [ ] **Lifts:** LiftTrack import (connection or CSV), anchor lift strength, bulk efficiency, sets per muscle group, recent sessions
6. [ ] **Garmin sync and Heart:** sleep, HRV, resting heart rate, runs and swims; aerobic efficiency, cardiac drift, intensity split, milestones
7. [ ] **Calendar:** read events, add workouts after confirmation
8. [ ] **Week start and week end:** the two guided reviews, Markdown copy, and offline use on the phone
9. [ ] **Overview analytics:** hybrid load timeline, this week's focus, 12-week consistency map
10. [ ] **Install and polish:** Android and iOS install, keyboard shortcuts, week-over-week history, setup guide

Later: full calorie logging, AI summaries, Strava, Garmin watch app.

## Notes from finished milestones

- **1 Foundation (2026-12-21):** app shell with the 5-tab navigation (bottom bar on phones, sidebar on desktop) in the PRD look. Overview shows today's session, last night's recovery and data age on demo data; the other tabs say which milestone builds them. API at `/api/v1`; `/health` is the only public route (`src/server/public-routes.ts`). Every other route answers 401 unless `DEMO_MODE` is `"true"`, which it is for now; milestone 3 must turn it off once login exists. Not deployed yet.
