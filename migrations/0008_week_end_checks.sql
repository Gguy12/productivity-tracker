-- Week end: stress outside training (1 to 5) and any pain or niggles.
ALTER TABLE week_reviews ADD COLUMN stress_score INTEGER CHECK (stress_score BETWEEN 1 AND 5);
ALTER TABLE week_reviews ADD COLUMN pain_note TEXT NOT NULL DEFAULT '';
