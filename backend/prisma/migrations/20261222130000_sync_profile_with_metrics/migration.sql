-- Рост и вес в профиле = последнее значение из журнала замеров.
-- Разово выравнивает данные, внесённые до того, как профиль и замеры стали связаны.

-- 1. В журнале есть замер: профиль берёт последний (значения вне пределов профиля пропускаются).
INSERT INTO "client_profiles" ("user_id")
SELECT DISTINCT "client_id" FROM "progress_metrics"
WHERE "weight_kg" IS NOT NULL OR "height_cm" IS NOT NULL
ON CONFLICT ("user_id") DO NOTHING;

UPDATE "client_profiles" cp
SET "weight_kg" = COALESCE((
      SELECT m."weight_kg" FROM "progress_metrics" m
      WHERE m."client_id" = cp."user_id" AND m."weight_kg" BETWEEN 30 AND 300
      ORDER BY m."metric_date" DESC, m."id" DESC LIMIT 1), cp."weight_kg"),
    "height_cm" = COALESCE((
      SELECT m."height_cm" FROM "progress_metrics" m
      WHERE m."client_id" = cp."user_id" AND m."height_cm" BETWEEN 100 AND 250
      ORDER BY m."metric_date" DESC, m."id" DESC LIMIT 1), cp."height_cm");

-- 2. Значение есть только в профиле: оно становится первым замером с датой сохранения профиля.
INSERT INTO "progress_metrics" ("client_id", "metric_date", "weight_kg", "height_cm")
SELECT s."user_id", s."day", s."weight", s."height"
FROM (
  SELECT cp."user_id", cp."updated_at"::date AS "day",
    CASE WHEN NOT EXISTS (SELECT 1 FROM "progress_metrics" m
      WHERE m."client_id" = cp."user_id" AND m."weight_kg" IS NOT NULL) THEN cp."weight_kg" END AS "weight",
    CASE WHEN NOT EXISTS (SELECT 1 FROM "progress_metrics" m
      WHERE m."client_id" = cp."user_id" AND m."height_cm" IS NOT NULL) THEN cp."height_cm" END AS "height"
  FROM "client_profiles" cp
) s
WHERE s."weight" IS NOT NULL OR s."height" IS NOT NULL;
