-- Автоматическая модерация: стоп-слова, настройки, журнал решений.
CREATE TABLE "stop_words" (
    "id" BIGSERIAL PRIMARY KEY,
    "phrase" VARCHAR(100) NOT NULL,
    -- block — не публиковать; review — отправить администратору
    "action" VARCHAR(10) NOT NULL DEFAULT 'block',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT "stop_words_phrase_key" UNIQUE ("phrase"),
    CONSTRAINT "stop_words_action_check" CHECK ("action" IN ('block', 'review'))
);

CREATE TABLE "moderation_settings" (
    "id" SMALLINT PRIMARY KEY DEFAULT 1,
    "auto_approve" BOOLEAN NOT NULL DEFAULT TRUE,
    "check_contacts" BOOLEAN NOT NULL DEFAULT TRUE,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT "moderation_settings_single_row" CHECK ("id" = 1)
);
INSERT INTO "moderation_settings" ("id") VALUES (1);

CREATE TABLE "moderation_events" (
    "id" BIGSERIAL PRIMARY KEY,
    "entity" VARCHAR(20) NOT NULL,
    "entity_id" BIGINT NOT NULL,
    "user_id" BIGINT REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "title" VARCHAR(200) NOT NULL DEFAULT '',
    "decision" VARCHAR(10) NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_moderation_events_created" ON "moderation_events"("created_at" DESC);

-- «*» в конце слова — любое окончание.
INSERT INTO "stop_words" ("phrase", "action") VALUES
    ('хуй*', 'block'), ('хуев*', 'block'), ('пизд*', 'block'), ('ебать*', 'block'),
    ('ебан*', 'block'), ('бляд*', 'block'), ('блять', 'block'), ('сука', 'block'), ('суки', 'block'),
    ('мудак*', 'block'), ('гандон*', 'block'), ('пидор*', 'block'), ('долбоеб*', 'block'),
    ('казино', 'block'), ('ставки на спорт', 'block'), ('закладк*', 'block'), ('наркотик*', 'block'),
    ('порно*', 'block'), ('эскорт*', 'block'),
    ('анаболик*', 'review'), ('стероид*', 'review'), ('кленбутерол*', 'review'), ('метандростенолон*', 'review'),
    ('курс тестостерона', 'review'), ('гарантир* результат*', 'review'), ('быстрый заработок', 'review');

-- Свои тренировки клиентов.
CREATE TABLE "user_workouts" (
    "id" BIGSERIAL PRIMARY KEY,
    "author_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "title" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    -- private — видит автор; review — ждёт администратора; public — видят все; rejected — не опубликована
    "status" VARCHAR(10) NOT NULL DEFAULT 'private',
    "status_comment" TEXT,
    "source_id" BIGINT REFERENCES "user_workouts"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    "copies_count" INTEGER NOT NULL DEFAULT 0,
    "published_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
    CONSTRAINT "user_workouts_status_check" CHECK ("status" IN ('private', 'review', 'public', 'rejected'))
);
CREATE INDEX "idx_user_workouts_author" ON "user_workouts"("author_id", "updated_at" DESC);
CREATE INDEX "idx_user_workouts_status" ON "user_workouts"("status", "published_at" DESC);

CREATE TABLE "user_workout_items" (
    "id" BIGSERIAL PRIMARY KEY,
    "workout_id" BIGINT NOT NULL REFERENCES "user_workouts"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "position" SMALLINT NOT NULL,
    "exercise_id" BIGINT NOT NULL REFERENCES "exercises"("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    "sets" SMALLINT NOT NULL,
    "reps" SMALLINT NOT NULL,
    "weight_kg" SMALLINT
);
CREATE INDEX "idx_user_workout_items_workout" ON "user_workout_items"("workout_id", "position");

-- Из какой своей тренировки задание попало в план.
ALTER TABLE "client_tasks"
    ADD COLUMN "user_workout_id" BIGINT REFERENCES "user_workouts"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
CREATE INDEX "idx_client_tasks_user_workout" ON "client_tasks"("user_workout_id");
