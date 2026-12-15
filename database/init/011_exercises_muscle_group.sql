ALTER TABLE IF EXISTS exercises
ADD COLUMN IF NOT EXISTS muscle_group VARCHAR(64);

UPDATE exercises
SET muscle_group = 'other'
WHERE muscle_group IS NULL OR muscle_group = '';

ALTER TABLE IF EXISTS exercises
ALTER COLUMN muscle_group SET DEFAULT 'other';

ALTER TABLE IF EXISTS exercises
ALTER COLUMN muscle_group SET NOT NULL;
