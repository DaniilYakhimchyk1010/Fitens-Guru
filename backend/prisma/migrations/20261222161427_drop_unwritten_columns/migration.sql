-- Удаление столбцов, которые приложение читало, но никогда не заполняло.
-- Вместе с training_day удаляются его ограничение уникальности и индекс.

ALTER TABLE "users" DROP COLUMN IF EXISTS "phone";

ALTER TABLE "client_profiles"
  DROP COLUMN IF EXISTS "health_constraints",
  DROP COLUMN IF EXISTS "body_fat_pct",
  DROP COLUMN IF EXISTS "notes";

ALTER TABLE "progress_metrics" DROP COLUMN IF EXISTS "body_fat_pct";
ALTER TABLE "client_training_days" DROP COLUMN IF EXISTS "training_day";
ALTER TABLE "client_tasks" DROP COLUMN IF EXISTS "planned_day";
