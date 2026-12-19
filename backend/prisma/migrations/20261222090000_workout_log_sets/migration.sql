-- Подходы тренировки по отдельности: [{"weight": 42.5, "reps": 10}, ...].
-- weight_kg, sets и reps остаются сводкой; у старых записей подходов нет (NULL).
ALTER TABLE "workout_logs" ADD COLUMN IF NOT EXISTS "set_details" JSONB;
