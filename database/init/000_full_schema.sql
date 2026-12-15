-- Full all-in-one SQL script for project setup/update.
-- Safe to run multiple times (idempotent where possible).

BEGIN;

CREATE TABLE IF NOT EXISTS roles (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(32) UNIQUE NOT NULL,
    name            VARCHAR(64) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(255) UNIQUE NOT NULL,
    password_hash   TEXT NOT NULL,
    first_name      VARCHAR(100) NOT NULL,
    last_name       VARCHAR(100) NOT NULL,
    birth_date      DATE,
    gender          VARCHAR(16),
    phone           VARCHAR(30),
    google_sub      VARCHAR(255) UNIQUE,
    telegram_id     BIGINT UNIQUE,
    google_calendar_refresh_token TEXT,
    google_calendar_access_token  TEXT,
    google_calendar_token_expiry  TIMESTAMPTZ,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS gender VARCHAR(16);
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_refresh_token TEXT;
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_access_token TEXT;
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_token_expiry TIMESTAMPTZ;
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_id VARCHAR(255);
ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS telegram_id BIGINT UNIQUE;
CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users (telegram_id)
  WHERE telegram_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS food_entries (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entry_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    meal_type       VARCHAR(32) NOT NULL DEFAULT 'meal',
    name            VARCHAR(200) NOT NULL,
    calories        INTEGER NOT NULL CHECK (calories >= 0),
    protein_g       NUMERIC(6,1),
    fat_g           NUMERIC(6,1),
    carbs_g         NUMERIC(6,1),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS coach_messages (
    id              BIGSERIAL PRIMARY KEY,
    coach_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS coach_clients (
    coach_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (client_id),
    CONSTRAINT coach_client_not_same CHECK (coach_id <> client_id)
);

CREATE TABLE IF NOT EXISTS coach_profiles (
    user_id         BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    photo_url       TEXT,
    achievements    TEXT NOT NULL DEFAULT '',
    age_years       SMALLINT CHECK (age_years IS NULL OR (age_years BETWEEN 16 AND 100)),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_profiles (
    user_id              BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    training_goal        TEXT,
    health_constraints   TEXT,
    height_cm            NUMERIC(5,2),
    weight_kg            NUMERIC(5,2),
    body_fat_pct         NUMERIC(5,2),
    notes                TEXT,
    photo_url            TEXT,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS client_profiles
ADD COLUMN IF NOT EXISTS photo_url TEXT;

CREATE TABLE IF NOT EXISTS training_types (
    id              BIGSERIAL PRIMARY KEY,
    code            VARCHAR(32) UNIQUE NOT NULL,
    name            VARCHAR(100) NOT NULL,
    description     TEXT,
    created_by      BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exercises (
    id                BIGSERIAL PRIMARY KEY,
    training_type_id  BIGINT REFERENCES training_types(id) ON DELETE SET NULL,
    muscle_group      VARCHAR(64) NOT NULL DEFAULT 'other',
    name              VARCHAR(150) NOT NULL,
    description       TEXT,
    instruction_text  TEXT,
    media_image_url   TEXT,
    media_video_url   TEXT,
    difficulty_level  SMALLINT CHECK (difficulty_level BETWEEN 1 AND 5),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS program_templates (
    id                BIGSERIAL PRIMARY KEY,
    name              VARCHAR(150) NOT NULL,
    description       TEXT,
    training_type_id  BIGINT REFERENCES training_types(id) ON DELETE SET NULL,
    created_by        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS program_template_items (
    id                  BIGSERIAL PRIMARY KEY,
    template_id         BIGINT NOT NULL REFERENCES program_templates(id) ON DELETE CASCADE,
    exercise_id         BIGINT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    day_number          SMALLINT NOT NULL CHECK (day_number BETWEEN 1 AND 31),
    target_sets         SMALLINT,
    target_reps         SMALLINT,
    target_duration_min SMALLINT,
    sort_order          SMALLINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS client_programs (
    id                  BIGSERIAL PRIMARY KEY,
    client_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    coach_id            BIGINT REFERENCES users(id) ON DELETE SET NULL,
    template_id         BIGINT REFERENCES program_templates(id) ON DELETE SET NULL,
    name                VARCHAR(150) NOT NULL,
    status              VARCHAR(20) NOT NULL DEFAULT 'active',
    starts_on           DATE,
    ends_on             DATE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT client_program_status_chk CHECK (status IN ('draft', 'active', 'archived'))
);

CREATE TABLE IF NOT EXISTS client_program_items (
    id                  BIGSERIAL PRIMARY KEY,
    program_id          BIGINT NOT NULL REFERENCES client_programs(id) ON DELETE CASCADE,
    exercise_id         BIGINT NOT NULL REFERENCES exercises(id) ON DELETE RESTRICT,
    planned_date        DATE,
    target_sets         SMALLINT,
    target_reps         SMALLINT,
    target_duration_min SMALLINT,
    is_optional         BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order          SMALLINT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS client_tasks (
    id                  BIGSERIAL PRIMARY KEY,
    client_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    program_item_id     BIGINT REFERENCES client_program_items(id) ON DELETE SET NULL,
    exercise_id         BIGINT REFERENCES exercises(id) ON DELETE SET NULL,
    planned_weekday     SMALLINT,
    title               VARCHAR(200) NOT NULL,
    description         TEXT,
    is_completed        BOOLEAN NOT NULL DEFAULT FALSE,
    completed_at        TIMESTAMPTZ,
    coach_comment       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_task_comments (
    id                  BIGSERIAL PRIMARY KEY,
    task_id             BIGINT NOT NULL REFERENCES client_tasks(id) ON DELETE CASCADE,
    coach_id            BIGINT REFERENCES users(id) ON DELETE SET NULL,
    comment_text        TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_training_days (
    id                  BIGSERIAL PRIMARY KEY,
    client_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    training_day        DATE,
    weekday_code        SMALLINT CHECK (weekday_code BETWEEN 1 AND 7),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT client_training_days_unique UNIQUE (client_id, training_day)
);

CREATE TABLE IF NOT EXISTS progress_metrics (
    id                  BIGSERIAL PRIMARY KEY,
    client_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    metric_date         DATE NOT NULL DEFAULT CURRENT_DATE,
    age_years           SMALLINT,
    height_cm           NUMERIC(5,2),
    weight_kg           NUMERIC(5,2),
    body_fat_pct        NUMERIC(5,2),
    chest_cm            NUMERIC(5,2),
    waist_cm            NUMERIC(5,2),
    hips_cm             NUMERIC(5,2),
    note                TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS progress_stats (
    id                  BIGSERIAL PRIMARY KEY,
    client_id           BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    period_start        DATE NOT NULL,
    period_end          DATE NOT NULL,
    completed_tasks     INTEGER NOT NULL DEFAULT 0,
    completion_rate_pct NUMERIC(5,2),
    workouts_done       INTEGER NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Incremental compatibility columns.
ALTER TABLE IF EXISTS progress_metrics
ADD COLUMN IF NOT EXISTS age_years SMALLINT;

ALTER TABLE IF EXISTS progress_metrics
ADD COLUMN IF NOT EXISTS height_cm NUMERIC(5,2);

ALTER TABLE IF EXISTS client_tasks
ADD COLUMN IF NOT EXISTS exercise_name VARCHAR(150),
ADD COLUMN IF NOT EXISTS planned_day DATE,
ADD COLUMN IF NOT EXISTS planned_weekday SMALLINT,
ADD COLUMN IF NOT EXISTS exercise_id BIGINT,
ADD COLUMN IF NOT EXISTS planned_weight_kg NUMERIC(6,2),
ADD COLUMN IF NOT EXISTS planned_sets SMALLINT,
ADD COLUMN IF NOT EXISTS planned_reps SMALLINT,
ADD COLUMN IF NOT EXISTS actual_weight_kg NUMERIC(6,2),
ADD COLUMN IF NOT EXISTS actual_sets SMALLINT,
ADD COLUMN IF NOT EXISTS actual_reps SMALLINT;

ALTER TABLE IF EXISTS client_tasks
  ADD COLUMN IF NOT EXISTS program_id BIGINT REFERENCES client_programs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS valid_from DATE,
  ADD COLUMN IF NOT EXISTS valid_until DATE;

UPDATE client_tasks t
SET program_id = sub.id
FROM (
  SELECT DISTINCT ON (client_id) id, client_id
  FROM client_programs
  ORDER BY client_id, id DESC
) sub
WHERE t.client_id = sub.client_id
  AND t.program_id IS NULL;

ALTER TABLE IF EXISTS exercises
ADD COLUMN IF NOT EXISTS instruction_text TEXT,
ADD COLUMN IF NOT EXISTS media_image_url TEXT,
ADD COLUMN IF NOT EXISTS media_video_url TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'client_tasks_exercise_id_fkey'
  ) THEN
    ALTER TABLE client_tasks
    ADD CONSTRAINT client_tasks_exercise_id_fkey
    FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE IF EXISTS client_training_days
ADD COLUMN IF NOT EXISTS weekday_code SMALLINT CHECK (weekday_code BETWEEN 1 AND 7);

-- Cleanup previous partial index name before data migration.
DROP INDEX IF EXISTS uq_client_training_days_client_weekday;

UPDATE client_tasks
SET planned_weekday = EXTRACT(ISODOW FROM planned_day)::SMALLINT
WHERE planned_weekday IS NULL AND planned_day IS NOT NULL;

UPDATE client_training_days
SET weekday_code = EXTRACT(ISODOW FROM training_day)::SMALLINT
WHERE weekday_code IS NULL AND training_day IS NOT NULL;

-- Remove duplicates before enforcing weekday uniqueness.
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

CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_coach_clients_coach ON coach_clients(coach_id);
CREATE INDEX IF NOT EXISTS idx_client_programs_client ON client_programs(client_id);
CREATE INDEX IF NOT EXISTS idx_client_tasks_client ON client_tasks(client_id);
CREATE INDEX IF NOT EXISTS idx_client_tasks_client_program ON client_tasks(client_id, program_id);
CREATE INDEX IF NOT EXISTS idx_client_task_comments_task ON client_task_comments(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_training_days_client_day ON client_training_days(client_id, training_day);
CREATE INDEX IF NOT EXISTS idx_progress_metrics_client_date ON progress_metrics(client_id, metric_date);

CREATE TABLE IF NOT EXISTS user_notifications (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_created
    ON user_notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_notifications_unread
    ON user_notifications(user_id)
    WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS payments (
    id                      BIGSERIAL PRIMARY KEY,
    user_id                 BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount_cents            INTEGER NOT NULL CHECK (amount_cents > 0),
    currency                VARCHAR(3) NOT NULL DEFAULT 'usd',
    product_code            VARCHAR(64) NOT NULL DEFAULT 'coach_subscription',
    product_name            VARCHAR(200) NOT NULL,
    status                  VARCHAR(32) NOT NULL DEFAULT 'pending',
    stripe_checkout_session_id VARCHAR(255) UNIQUE,
    stripe_payment_intent_id   VARCHAR(255),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT payments_status_chk CHECK (
      status IN ('pending', 'paid', 'failed', 'canceled', 'expired')
    )
);

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments (user_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status);

INSERT INTO roles (code, name)
VALUES
    ('ADMIN', 'Administrator'),
    ('COACH', 'Coach'),
    ('CLIENT', 'Client')
ON CONFLICT (code) DO NOTHING;

-- Один активный тренер на клиента: миграция со старой схемы PK (coach_id, client_id).
DO $$
DECLARE
  pk_col_count int;
BEGIN
  SELECT COUNT(*)::int INTO pk_col_count
  FROM information_schema.key_column_usage kcu
  WHERE kcu.table_schema = 'public'
    AND kcu.table_name = 'coach_clients'
    AND kcu.constraint_name = (
      SELECT tc.constraint_name
      FROM information_schema.table_constraints tc
      WHERE tc.table_schema = 'public'
        AND tc.table_name = 'coach_clients'
        AND tc.constraint_type = 'PRIMARY KEY'
      LIMIT 1
    );

  IF pk_col_count = 2 THEN
    DELETE FROM coach_clients
    WHERE ctid NOT IN (
      SELECT DISTINCT ON (client_id) ctid
      FROM coach_clients
      ORDER BY client_id, assigned_at DESC, coach_id ASC
    );
    ALTER TABLE coach_clients DROP CONSTRAINT IF EXISTS coach_clients_pkey;
    ALTER TABLE coach_clients ADD PRIMARY KEY (client_id);
  END IF;
END $$;

DROP INDEX IF EXISTS idx_coach_clients_client;

COMMIT;
