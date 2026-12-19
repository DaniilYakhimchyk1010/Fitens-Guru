-- Вес в истории тренировок: дробные килограммы (42,5). Целые значения сохраняются как есть.
ALTER TABLE "workout_logs" ALTER COLUMN "weight_kg" TYPE NUMERIC(6, 2);
