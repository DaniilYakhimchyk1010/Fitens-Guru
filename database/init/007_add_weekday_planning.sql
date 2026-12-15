ALTER TABLE IF EXISTS client_tasks
ADD COLUMN IF NOT EXISTS planned_weekday SMALLINT;

ALTER TABLE IF EXISTS client_training_days
ADD COLUMN IF NOT EXISTS weekday_code SMALLINT CHECK (weekday_code BETWEEN 1 AND 7);

UPDATE client_tasks
SET planned_weekday = EXTRACT(ISODOW FROM planned_day)::SMALLINT
WHERE planned_weekday IS NULL AND planned_day IS NOT NULL;

UPDATE client_training_days
SET weekday_code = EXTRACT(ISODOW FROM training_day)::SMALLINT
WHERE weekday_code IS NULL AND training_day IS NOT NULL;

DELETE FROM client_training_days
WHERE id IN (
  SELECT id
  FROM (
    SELECT
      id,
      ROW_NUMBER() OVER (
        PARTITION BY client_id, weekday_code
        ORDER BY created_at ASC, id ASC
      ) AS duplicate_rank
    FROM client_training_days
    WHERE weekday_code IS NOT NULL
  ) ranked_days
  WHERE duplicate_rank > 1
);

DELETE FROM client_training_days
WHERE weekday_code IS NULL;

ALTER TABLE IF EXISTS client_training_days
ALTER COLUMN weekday_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'client_training_days_client_weekday_key'
  ) THEN
    ALTER TABLE client_training_days
    ADD CONSTRAINT client_training_days_client_weekday_key
    UNIQUE (client_id, weekday_code);
  END IF;
END $$;
