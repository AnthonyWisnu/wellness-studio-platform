ALTER TABLE studio_policy
  ALTER COLUMN booking_cutoff_minutes SET DEFAULT 30,
  ALTER COLUMN cancellation_cutoff_minutes SET DEFAULT 60;

UPDATE studio_policy
SET booking_cutoff_minutes = 30,
    cancellation_cutoff_minutes = 60,
    updated_at = now()
WHERE studio_id = 1
  AND booking_cutoff_minutes IN (15, 120)
  AND cancellation_cutoff_minutes = 1440;
