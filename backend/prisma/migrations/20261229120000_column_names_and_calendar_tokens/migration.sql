-- Единицы измерения убраны из названий столбцов и перенесены в комментарии к ним.
-- RENAME сохраняет данные, индексы и ограничения.

ALTER TABLE "client_profiles" RENAME COLUMN "height_cm" TO "height";
ALTER TABLE "client_profiles" RENAME COLUMN "weight_kg" TO "weight";
ALTER TABLE "progress_metrics" RENAME COLUMN "height_cm" TO "height";
ALTER TABLE "progress_metrics" RENAME COLUMN "weight_kg" TO "weight";
ALTER TABLE "progress_metrics" RENAME COLUMN "chest_cm" TO "chest";
ALTER TABLE "progress_metrics" RENAME COLUMN "waist_cm" TO "waist";
ALTER TABLE "progress_metrics" RENAME COLUMN "hips_cm" TO "hips";
ALTER TABLE "progress_metrics" RENAME COLUMN "age_years" TO "age";
ALTER TABLE "client_tasks" RENAME COLUMN "planned_weight_kg" TO "planned_weight";
ALTER TABLE "client_tasks" RENAME COLUMN "actual_weight_kg" TO "actual_weight";
ALTER TABLE "workout_logs" RENAME COLUMN "weight_kg" TO "weight";
ALTER TABLE "user_workout_items" RENAME COLUMN "weight_kg" TO "weight";
ALTER TABLE "foods" RENAME COLUMN "protein_g" TO "protein";
ALTER TABLE "foods" RENAME COLUMN "fat_g" TO "fat";
ALTER TABLE "foods" RENAME COLUMN "carbs_g" TO "carbs";
ALTER TABLE "nutrition_plans" RENAME COLUMN "protein_g" TO "protein";
ALTER TABLE "nutrition_plans" RENAME COLUMN "fat_g" TO "fat";
ALTER TABLE "nutrition_plans" RENAME COLUMN "carbs_g" TO "carbs";
ALTER TABLE "nutrition_plan_items" RENAME COLUMN "grams" TO "portion_size";
ALTER TABLE "nutrition_plan_items" RENAME COLUMN "protein_g" TO "protein";
ALTER TABLE "nutrition_plan_items" RENAME COLUMN "fat_g" TO "fat";
ALTER TABLE "nutrition_plan_items" RENAME COLUMN "carbs_g" TO "carbs";
ALTER TABLE "food_entries" RENAME COLUMN "grams" TO "portion_size";
ALTER TABLE "food_entries" RENAME COLUMN "protein_g" TO "protein";
ALTER TABLE "food_entries" RENAME COLUMN "fat_g" TO "fat";
ALTER TABLE "food_entries" RENAME COLUMN "carbs_g" TO "carbs";
ALTER TABLE "coach_profiles" RENAME COLUMN "age_years" TO "age";
ALTER TABLE "coach_profiles" RENAME COLUMN "experience_years" TO "experience";
ALTER TABLE "platform_plans" RENAME COLUMN "price_cents" TO "price";
ALTER TABLE "platform_plans" RENAME COLUMN "period_days" TO "period";
ALTER TABLE "coach_offers" RENAME COLUMN "price_cents" TO "price";
ALTER TABLE "coach_offers" RENAME COLUMN "duration_weeks" TO "duration";
ALTER TABLE "coach_engagements" RENAME COLUMN "price_cents_snapshot" TO "price_snapshot";
ALTER TABLE "payments" RENAME COLUMN "amount_cents" TO "amount";

-- В базах, созданных до 0_init, части ограничений может не быть, поэтому переименовываются только имеющиеся.
DO $$
DECLARE
  item RECORD;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('payments', 'payments_amount_cents_check', 'payments_amount_check'),
      ('coach_profiles', 'coach_profiles_age_years_check', 'coach_profiles_age_check'),
      ('coach_profiles', 'coach_profiles_experience_years_check', 'coach_profiles_experience_check'),
      ('foods', 'foods_protein_g_check', 'foods_protein_check'),
      ('foods', 'foods_fat_g_check', 'foods_fat_check'),
      ('foods', 'foods_carbs_g_check', 'foods_carbs_check'),
      ('nutrition_plan_items', 'nutrition_plan_items_grams_check', 'nutrition_plan_items_portion_size_check')
    ) AS renames(table_name, old_name, new_name)
  LOOP
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = item.table_name::regclass AND conname = item.old_name
    ) THEN
      EXECUTE format('ALTER TABLE %I RENAME CONSTRAINT %I TO %I', item.table_name, item.old_name, item.new_name);
    END IF;
  END LOOP;

  -- NOT VALID: старые строки не проверяются, новые и изменённые – проверяются.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'coach_profiles'::regclass AND conname = 'coach_profiles_age_check'
  ) THEN
    ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_age_check"
      CHECK ("age" IS NULL OR ("age" >= 16 AND "age" <= 100)) NOT VALID;
  END IF;
END $$;

COMMENT ON COLUMN "client_profiles"."height" IS 'Рост, см';
COMMENT ON COLUMN "client_profiles"."weight" IS 'Вес, кг';
COMMENT ON COLUMN "progress_metrics"."height" IS 'Рост, см';
COMMENT ON COLUMN "progress_metrics"."weight" IS 'Вес, кг';
COMMENT ON COLUMN "progress_metrics"."chest" IS 'Обхват груди, см';
COMMENT ON COLUMN "progress_metrics"."waist" IS 'Обхват талии, см';
COMMENT ON COLUMN "progress_metrics"."hips" IS 'Обхват бёдер, см';
COMMENT ON COLUMN "progress_metrics"."age" IS 'Возраст на дату замера, полных лет';
COMMENT ON COLUMN "client_tasks"."planned_weight" IS 'Плановый вес, кг';
COMMENT ON COLUMN "client_tasks"."actual_weight" IS 'Фактический вес, кг';
COMMENT ON COLUMN "workout_logs"."weight" IS 'Рабочий вес, кг';
COMMENT ON COLUMN "user_workout_items"."weight" IS 'Рабочий вес, кг';
COMMENT ON COLUMN "foods"."protein" IS 'Белки, г на 100 г продукта';
COMMENT ON COLUMN "foods"."fat" IS 'Жиры, г на 100 г продукта';
COMMENT ON COLUMN "foods"."carbs" IS 'Углеводы, г на 100 г продукта';
COMMENT ON COLUMN "nutrition_plans"."protein" IS 'Белки, г в день';
COMMENT ON COLUMN "nutrition_plans"."fat" IS 'Жиры, г в день';
COMMENT ON COLUMN "nutrition_plans"."carbs" IS 'Углеводы, г в день';
COMMENT ON COLUMN "nutrition_plan_items"."portion_size" IS 'Вес порции, г';
COMMENT ON COLUMN "nutrition_plan_items"."protein" IS 'Белки, г в порции';
COMMENT ON COLUMN "nutrition_plan_items"."fat" IS 'Жиры, г в порции';
COMMENT ON COLUMN "nutrition_plan_items"."carbs" IS 'Углеводы, г в порции';
COMMENT ON COLUMN "food_entries"."portion_size" IS 'Вес порции, г';
COMMENT ON COLUMN "food_entries"."protein" IS 'Белки, г в порции';
COMMENT ON COLUMN "food_entries"."fat" IS 'Жиры, г в порции';
COMMENT ON COLUMN "food_entries"."carbs" IS 'Углеводы, г в порции';
COMMENT ON COLUMN "coach_profiles"."age" IS 'Возраст, полных лет';
COMMENT ON COLUMN "coach_profiles"."experience" IS 'Опыт работы, полных лет';
COMMENT ON COLUMN "platform_plans"."price" IS 'Цена в минимальных единицах валюты (копейках): 3000 = 30 BYN';
COMMENT ON COLUMN "platform_plans"."period" IS 'Срок размещения, дней';
COMMENT ON COLUMN "coach_offers"."price" IS 'Цена в минимальных единицах валюты (копейках): 4500 = 45 BYN';
COMMENT ON COLUMN "coach_offers"."duration" IS 'Длительность программы, недель';
COMMENT ON COLUMN "coach_engagements"."price_snapshot" IS 'Цена на момент заявки в минимальных единицах валюты (копейках)';
COMMENT ON COLUMN "payments"."amount" IS 'Сумма в минимальных единицах валюты (копейках)';

-- Подключение Google Календаря вынесено из users. Access-токен в базе больше не хранится:
-- он живёт около часа и кэшируется в памяти сервера.
CREATE TABLE "google_calendar_connections" (
  "user_id" BIGINT NOT NULL,
  "refresh_token_encrypted" TEXT NOT NULL,
  "calendar_id" VARCHAR(255),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_calendar_connections_pkey" PRIMARY KEY ("user_id"),
  CONSTRAINT "google_calendar_connections_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
COMMENT ON COLUMN "google_calendar_connections"."refresh_token_encrypted" IS 'Refresh-токен Google, зашифрован AES-256-GCM; ключ хранится вне базы';

-- Ключа шифрования в SQL нет, поэтому токены переносятся как есть,
-- а сервер шифрует их при первом запуске (googleCalendarRepository.encryptLegacyTokens).
INSERT INTO "google_calendar_connections" ("user_id", "refresh_token_encrypted", "calendar_id")
SELECT "id", "google_calendar_refresh_token", "google_calendar_id"
FROM "users"
WHERE "google_calendar_refresh_token" IS NOT NULL;

ALTER TABLE "users"
  DROP COLUMN "google_calendar_refresh_token",
  DROP COLUMN "google_calendar_access_token",
  DROP COLUMN "google_calendar_token_expiry",
  DROP COLUMN "google_calendar_id";
