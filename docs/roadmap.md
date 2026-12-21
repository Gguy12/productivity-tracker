# Roadmap

One item per session where possible. Each ends tested and usable.

1. [x] **Foundation:** app skeleton, theme, demo data, commands, and tests on every PR
2. [ ] **Connection check:** prove where the Garmin sync can run, and whether the app can connect to LiftTrack
3. [ ] **Login and database:** owner-only access, export and delete
4. [ ] **Training plan:** view and edit; import from LiftTrack if possible
5. [ ] **Progress:** body weight and strength trends
6. [ ] **Garmin sync:** sleep, recovery, activities, weight
7. [ ] **Calendar:** read events, add workouts after confirmation
8. [ ] **Week opener and closer:** including offline use on the phone
9. [ ] **Install and polish:** Android and iOS install, setup guide

Later: AI summaries, calorie logging, Garmin watch app.

## Notes from finished milestones

- **1 Foundation (2026-12-21):** Today screen (workout, last night's recovery, data age) on demo data. API at `/api/v1`; `/health` is the only public route (`src/server/public-routes.ts`). Every other route answers 401 unless `DEMO_MODE` is `"true"`, which it is for now; milestone 3 must turn it off once login exists. Not deployed yet.
