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

Navigation has 3 tabs: Home, Trends and Week. A bottom tab bar on phones and a slim, collapsible sidebar on desktop with sync status at the bottom. Dark by default; a light mode is optional.

The goal is consistency, not a dashboard of everything. Home shows readiness, what to focus on this week and planned against done. Trend charts live in Trends.

## Home

- **Daily check-in:** feel 1 to 5 (unlocks HRV, resting heart rate and a status: push, auto-regulate, or rest) and body weight.
- **Focus on:** the goals this week is behind on, furthest behind first, with the numbers (`src/core/focus.ts`): Kickoff targets (lifting, cardio, deep work) behind the pace that reaches them by Saturday, big rocks still open from Wednesday, muscle groups under their weekly band, and body weight off the lean-bulk pace. No Kickoff links to Kickoff.
- **This week:** workouts done against the LiftTrack weekly goal, days left, and the next planned workout.
- **Get back on track:** each workout missed this week, with the first free day to move it to.
- **Consistency:** workouts done against the goal for the last 12 weeks.

## Trends

- **Changes:** Slipping and Exceptional, up to 3 trends each, worst or best first. Each trend compares the last 2 finished weeks with the 6 weeks before them, and shows the numbers. Trends: estimated 1RM of the 3 most-trained lifts, workouts done, planned workouts missed, working sets, volume per lift session, sets per muscle group, cardio minutes, days weighed in, body weight (judged by its lean-bulk rate), resting heart rate and HRV (`src/core/signals.ts`). Steady trends and those without enough data fold away. Numbers to check lists sessions that can't be right.
- Trends has 3 tabs, each with its own address: Changes (`#trends`), Lifts (`#lifts`) and Heart (`#heart`), described below.

## Week

Plan, Kickoff and Wrap-Up, switched at the top of the tab. Weeks run Sunday to Saturday. Plan shows this week or next as seven day buttons; a day opens its planned workouts (done, missed or planned), lifts and cardio logged, and when its training is in Google Calendar. Other calendar events are not listed. A planned workout not yet in the calendar gets a suggested free time to add, and only events the app added can be removed, each after confirming that exact change. Each planned workout lists LiftTrack's exercises and working sets. A free time offered for a workout can be changed before adding, and a clash with an event is named. One switch on Plan adds LiftTrack workouts to Google Calendar automatically (off until turned on): two weeks ahead, each at the owner's usual time for that workout or else the first free time that day, moved or removed when LiftTrack changes, and only the app's own events are ever touched. When a workout is missed, Home and the reminder say where to move it, protecting in order: 2 rest days a week, then push and pull, upper, lower and legs, then cardio. Kickoff's Lock week button lists what is still missing when pressed too early. Wrap-Up asks one reason for each missed workout and one change for next week; Kickoff shows last week's numbers, reasons that keep coming back, a realistic lifting target and a backup for the hardest day.

### Lifts

- **Anchor lifts:** estimated one-rep max (Epley: weight × (1 + reps / 30)) over time, with the top set (weight × reps @ RPE) and personal record badges. Toggle absolute kg or kg per body weight.
- **Bulk efficiency:** 7-day body weight next to a combined strength index, to check that weight gain becomes strength.
- **Effective sets per muscle group:** working sets at RPE 7 or more in the last 7 days, against a target band. Grey under, blue in range, amber over.
- **Recent sessions:** date, split, duration, working sets, average RPE and records. A row opens to show every set.
- Timeframe: 4 weeks, 12 weeks, 6 months or all. Import from LiftTrack.

### Heart

- **Aerobic efficiency:** speed per heartbeat on steady Zone 2 runs over 25 minutes, with a 4-week trend.
- **Cardiac drift:** first half versus second half of steady runs over 30 minutes, against a 5% line. Runs on lifting days are tagged.
- **Intensity split:** weekly easy, middle and hard minutes, with the easy share (80/20 badge) shown so easy runs stay easy.
- **Recovery:** 30 days of HRV (7-day rolling, in a personal baseline band) and resting heart rate.
- **Swim:** distance, pace per 100 m and drill tags. **Milestones:** longest run, longest swim and monthly aerobic volume toward long-term events.
- Filters: sport (all, run, swim) and timeframe.

## Reminders by place

Any reminder can come on arriving within 1 km of a place, only between hours the owner picks, instead of at its hour. The place is picked on a pop-up map: tap it, search by name, or use where the phone is now. It works while the app is open on the phone; the position stays on the phone.

## Productivity

This week's deep work and shallow work, planned in Kickoff. Each deep work session is a titled 3-hour timer toward the week's deep work goal; shallow tasks (cleaning, cooking, errands) get 15 to 60 minutes. One timer runs at a time and keeps running with the app closed; finishing late counts only the planned length. After each timer a short review: for deep work, what got done, focus depth (1 to 5), times attention broke, phone out of reach, too easy or too hard, energy left and the next step; for shallow work, what got done. Finished deep work sessions count as deep work blocks on Home and in Wrap-Up.

### Kickoff (under 10 minutes)

Four steps in one column, with a timer:

1. **Reality check:** chips for the week's friction (normal, heavy work or commute, travel or duty, late nights, deload) and a line on which days are tight.
2. **3 big rocks:** one each for work or study, training, and personal life. Never more than 3.
3. **If-then rules:** at most 2, each an obstacle with a concrete fallback.
4. **Targets:** lifting sessions, cardio sessions, daily calories and deep work blocks, pre-filled from last week. Then lock the week. Workouts go to Google Calendar only after the owner confirms them.

Last week's "one system upgrade" shows at the top.

### Wrap-Up (under 10 minutes)

1. **Scorecard (automatic):** lifts and records, muscle groups under target, Zone 2 versus harder minutes, efficiency and drift, 7-day weight and change, HRV against baseline, big rocks done.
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
