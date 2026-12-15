-- Тип нагрузки: weighted | bodyweight | cardio
ALTER TABLE IF EXISTS exercises
ADD COLUMN IF NOT EXISTS load_type VARCHAR(32);

UPDATE exercises
SET load_type = 'weighted'
WHERE load_type IS NULL OR load_type = '';

UPDATE exercises
SET load_type = 'cardio'
WHERE muscle_group = 'cardio'
  AND load_type = 'weighted';

-- Частые упражнения с весом тела (эвристика для уже созданных записей)
UPDATE exercises
SET load_type = 'bodyweight'
WHERE load_type = 'weighted'
  AND (
    name ILIKE '%отжим%'
    OR name ILIKE '%подтягив%'
    OR name ILIKE '%планка%'
    OR name ILIKE '%берпи%'
    OR name ILIKE '%burpee%'
    OR name ILIKE '%push%up%'
    OR name ILIKE '%pull%up%'
    OR name ILIKE '%chin%up%'
    OR name ILIKE '%скручиван%'
    OR name ILIKE '%выпад%без%'
    OR name ILIKE '%присед%без вес%'
    OR name ILIKE '%bodyweight%'
    OR name ILIKE '%вес тела%'
  );

ALTER TABLE IF EXISTS exercises
ALTER COLUMN load_type SET DEFAULT 'weighted';

ALTER TABLE IF EXISTS exercises
ALTER COLUMN load_type SET NOT NULL;
