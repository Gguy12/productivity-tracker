# Product

## Goal

Help the owner follow a hybrid plan (lifting, running and swimming), gain weight at a sensible rate, and get stronger, with little daily effort. Later the balance shifts from bulking toward endurance events.

## First version

- **Today:** today's workout, today's events, and last night's recovery.
- **Plan:** the training plan, with exercises, sets, reps and target weights.
- **Progress:** body weight trend against target rate, strength per exercise, and endurance volume.
- **Plan versus done:** planned and completed sessions by type, so a skipped session type is obvious.
- **Stalls:** flag a lift that stops improving, and show what changed, such as exercise order.
- **Week opener:** Sunday, 10 minutes at most. Last week's results and growth, then this week's plan. Workouts are added to Google Calendar after confirmation.
- **Week closer:** Thursday, a few minutes. Friday and Saturday sessions count in the next opener. What got done, what was missed and why, and one thing to improve.

## Where it is used

Both reviews happen on a phone, on a train. They must work one-handed and without signal: data is saved on the phone beforehand, and answers sync later.

## Training rules to build in

Ideas adopted from an outside review (2026-12-21). Numbers below are starting rules, tuned once real data exists.

- **Input next to outcome:** each progress view pairs what the owner controls this week with the slow result it drives. Effective hard sets lead strength (estimated one-rep max); Zone 2 minutes lead aerobic efficiency; days on target weight-gain intake lead the 7-day rolling body weight.
- **Feel first:** Today asks "How do you feel, 1 to 5?" with one tap before it shows HRV and resting heart rate, so the numbers don't set the mood.
- **Few alerts:** recovery is flagged only after 2 or more days in a row with HRV clearly below its own 7-day baseline. One bad night is not an alert.
- **Strength:** estimated one-rep max per main lift (Epley: weight × (1 + reps / 30)), and weekly hard sets per muscle group against a target range, with a warning above it.
- **Endurance:** aerobic efficiency on steady runs (speed per heartbeat), cardiac drift between the first and second half of long runs (aim under 5%), and the weekly share of easy versus hard minutes.
- **Hybrid clashes:** mark a run within 24 hours of heavy leg training, so a poor run has its likely reason next to it.
- **Week opener:** at most 2 "if this happens, then I do that" rules for the week's likely obstacles, besides the plan.
- **Week closer:** one tap per rule (keep, change, drop), the week's biggest win and friction, and one change for next week that shows up in the next opener.

## Advice

Fixed, tested rules. Each suggestion shows its reason and can be rejected. AI may be added later, behind the same interface. This is not medical advice.

## Not in the first version

Calorie logging, photos, tasks and habits, multiple users, Hebrew, AI, watch app.

Also left out from the same review: deep work and study tracking, a multi-chart dashboard (we keep one question per screen), Next.js and a paid database (we keep the free Cloudflare setup), and Markdown export of reviews (maybe later).

## Still needed from the owner

- Injuries or limits
- Rough dates for the weight goal and endurance events

Real answers go in `/data/`, never in this public repo.
