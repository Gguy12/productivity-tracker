# Product

Working title: APEX-OS. A personal telemetry dashboard for a hybrid athlete who is also an engineer: lifting, running, swimming, bulking, recovery and deep work in one place.

## Goal

Answer a few decisions fast, with little daily effort: Am I recovering? Is my bulk on pace? Am I getting stronger? Is my aerobic base growing? Did I protect my deep work? Later the balance shifts from bulking toward endurance events.

## Principles

- **Zero fluff.** Every chart answers one decision, and its title says which.
- **Input next to outcome.** Each key number pairs something the owner controls this week (the lead) with the slow result it drives (the lag). At most 2 or 3 pairs per area.
- **Automate passive data.** Lifts, runs, swims, sleep, HRV and resting heart rate sync on their own.
- **Friction budget.** The daily check-in takes under 15 seconds. Each weekly review takes under 10 minutes, with a visible timer.
- **Feel first.** The check-in asks "How do you feel, 1 to 5?" before it shows HRV and resting heart rate, so the numbers don't set the mood.
- **Few alerts.** Recovery is flagged only after 2 or more days in a row clearly below the owner's own 7-day baseline.

## Look

Dark, dense and calm, like Linear, Grafana or Whoop: near-black background, 1 px bordered surfaces, Inter for text and JetBrains Mono for every number. Colors mean one thing each: blue for strength, green for cardio and heart, purple for productivity and weekly reviews, amber for warnings, red for alerts. Exact tokens live in `src/client/theme.css`; rules in `.claude/rules/ui.md`.

Navigation has 5 tabs: a bottom tab bar on phones and a slim, collapsible sidebar on desktop with sync status at the bottom. Dark by default; a light mode is optional.

## The 5 tabs

### 1. Overview ("Mission Control")

A 30-second morning and evening check.

- **Daily check-in:** feel 1 to 5 (unlocks HRV, resting heart rate and a status: push, auto-regulate, or rest), plus up to 4 one-tap keystones: morning protocol done, fuel target hit, deep work blocks done, and body weight.
- **Today:** today's session and last night's recovery.
- **4 lead-versus-lag cards:** lean bulk (7-day rolling median weight; lead: days on calorie target), strength (4-week change in estimated one-rep max on anchor lifts; lead: sessions done), aerobic engine (Zone 2 efficiency; lead: Zone 2 minutes), deep work (focused hours; lead: weekly big rocks done). Each has a 14-day sparkline.
- **Hybrid load timeline:** 14 days of muscular load (hard sets) and cardio load, with the 7-day HRV line in its normal band. A dot marks a run within 12 to 24 hours of heavy legs.
- **This week's focus:** the 3 big rocks (checkable) and up to 2 if-then rules from Week start.
- **12-week consistency map:** toggleable rows for lifts, cardio, morning protocol, calories and deep work, without punishing one missed day.

### 2. Lifts

- **Anchor lifts:** estimated one-rep max (Epley: weight × (1 + reps / 30)) over time, with the top set (weight × reps @ RPE) and personal record badges. Toggle absolute kg or kg per body weight.
- **Bulk efficiency:** 7-day body weight next to a combined strength index, to check that weight gain becomes strength.
- **Effective sets per muscle group:** working sets at RPE 7 or more in the last 7 days, against a target band. Grey under, blue in range, amber over.
- **Recent sessions:** date, split, duration, working sets, average RPE and records. A row opens to show every set.
- Timeframe: 4 weeks, 12 weeks, 6 months or all. Import from LiftTrack.

### 3. Heart

- **Aerobic efficiency:** speed per heartbeat on steady Zone 2 runs over 25 minutes, with a 4-week trend.
- **Cardiac drift:** first half versus second half of steady runs over 30 minutes, against a 5% line. Runs on lifting days are tagged.
- **Intensity split:** weekly easy, middle and hard minutes, with the easy share (80/20 badge) shown so easy runs stay easy.
- **Recovery:** 30 days of HRV (7-day rolling, in a personal baseline band) and resting heart rate.
- **Swim:** distance, pace per 100 m and drill tags. **Milestones:** longest run, longest swim and monthly aerobic volume toward long-term events.
- Filters: sport (all, run, swim) and timeframe.

### 4. Week start (under 10 minutes)

Four steps in one column, with a timer:

1. **Reality check:** chips for the week's friction (normal, heavy work or commute, travel or duty, late nights, deload) and a line on which days are tight.
2. **3 big rocks:** one each for work or study, training and fuel, and personal life. Never more than 3.
3. **If-then rules:** at most 2, each an obstacle with a concrete fallback.
4. **Targets:** lifting sessions, cardio sessions, daily calories and deep work blocks, pre-filled from last week. Then lock the week; it shows on Overview. Workouts go to Google Calendar only after the owner confirms them.

Last week's "one system upgrade" shows at the top.

### 5. Week end (under 10 minutes)

1. **Scorecard (automatic):** lifts and records, muscle groups under target, Zone 2 versus harder minutes, efficiency and drift, 7-day weight and change, calorie compliance, HRV against baseline, keystone %, big rocks done.
2. **Diagnosis:** energy, training quality and focus, 1 to 5 each, and 2 or 3 sentences on what collided.
3. **Rule audit and reflection:** keep, change or drop each rule. Biggest win, biggest friction, and one system upgrade for next week.
4. **Close:** save the review, or copy it as Markdown with YAML front matter for a notes app such as Obsidian.

## Where it is used

Reviews often happen on a phone, on a train. They must work one-handed and without signal: data is saved on the phone beforehand, and answers sync later.

## Advice

Fixed, tested rules. Each suggestion shows its reason and can be rejected. AI may be added later, behind the same interface. This is not medical advice.

## Not in the first version

Full calorie and macro logging (only "target hit" for now), photos, multiple users, Hebrew, AI, the Garmin watch app, Strava, and keyboard shortcuts (they come with polish).

## Still needed from the owner

- Injuries or limits
- Rough dates for the weight goal and endurance events
- Personal targets (goal weight, calories, sets per muscle group)

Real answers go in `/data/`, never in this public repo.
