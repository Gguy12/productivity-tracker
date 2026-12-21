-- The owner's weeks now run Sunday to Saturday. Weeks saved under their Monday move to the Sunday before it.
UPDATE week_plans SET week_start_date = date(week_start_date, '-1 day') WHERE strftime('%w', week_start_date) = '1';
UPDATE week_reviews SET week_start_date = date(week_start_date, '-1 day') WHERE strftime('%w', week_start_date) = '1';
UPDATE workout_goals SET week_start = date(week_start, '-1 day') WHERE strftime('%w', week_start) = '1';
