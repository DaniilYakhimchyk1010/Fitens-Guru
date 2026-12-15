-- История выполнения упражнений: одна запись на задание и день тренировки.
-- Повторяющееся задание раньше хранило только последний факт; для силового прогресса нужна вся история.
CREATE TABLE IF NOT EXISTS "workout_logs" (
    "id" BIGSERIAL PRIMARY KEY,
    "client_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
    "task_id" BIGINT REFERENCES "client_tasks"("id") ON DELETE SET NULL,
    "exercise_id" BIGINT REFERENCES "exercises"("id") ON DELETE SET NULL,
    "exercise_name" VARCHAR(200) NOT NULL,
    "performed_on" DATE NOT NULL,
    "weight_kg" INTEGER,
    "sets" SMALLINT,
    "reps" SMALLINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT "workout_logs_task_day_key" UNIQUE ("task_id", "performed_on")
);

CREATE INDEX IF NOT EXISTS "idx_workout_logs_client_day" ON "workout_logs"("client_id", "performed_on");

-- Перенос уже отмеченных выполнений.
INSERT INTO "workout_logs" ("client_id", "task_id", "exercise_id", "exercise_name", "performed_on", "weight_kg", "sets", "reps")
SELECT t."client_id", t."id", t."exercise_id",
       COALESCE(e."name", t."exercise_name", t."title"),
       (t."completed_at" AT TIME ZONE 'UTC')::date,
       ROUND(t."actual_weight_kg")::int, t."actual_sets", t."actual_reps"
FROM "client_tasks" t
LEFT JOIN "exercises" e ON e."id" = t."exercise_id"
WHERE t."is_completed" = TRUE AND t."completed_at" IS NOT NULL
ON CONFLICT ("task_id", "performed_on") DO NOTHING;
