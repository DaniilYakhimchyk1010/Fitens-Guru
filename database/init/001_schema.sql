-- Base schema for fitness course project.
-- Keep schema minimal and extensible for REST API layer.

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
    phone           VARCHAR(30),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

-- Explicit coach-client relation (for coach view "my clients").
CREATE TABLE IF NOT EXISTS coach_clients (
    coach_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (client_id),
    CONSTRAINT coach_client_not_same CHECK (coach_id <> client_id)
);

-- Client profile with goals/constraints/body params.
CREATE TABLE IF NOT EXISTS client_profiles (
    user_id              BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    training_goal        TEXT,
    health_constraints   TEXT,
    height_cm            NUMERIC(5,2),
    weight_kg            NUMERIC(5,2),
    body_fat_pct         NUMERIC(5,2),
    notes                TEXT,
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
    name              VARCHAR(150) NOT NULL,
    description       TEXT,
    instruction_text  TEXT,
    media_image_url   TEXT,
    media_video_url   TEXT,
    difficulty_level  SMALLINT CHECK (difficulty_level BETWEEN 1 AND 5),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Templates managed by admin.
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

-- Program assigned to concrete client (coach can manage).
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

-- Task completion + coach comments.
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

-- Granular progress records.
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

-- Aggregated stats snapshots for dashboards.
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

CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id);
CREATE INDEX IF NOT EXISTS idx_coach_clients_coach ON coach_clients(coach_id);
CREATE INDEX IF NOT EXISTS idx_client_programs_client ON client_programs(client_id);
CREATE INDEX IF NOT EXISTS idx_client_tasks_client ON client_tasks(client_id);
CREATE INDEX IF NOT EXISTS idx_client_task_comments_task ON client_task_comments(task_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_training_days_client_day ON client_training_days(client_id, training_day);
CREATE INDEX IF NOT EXISTS idx_progress_metrics_client_date ON progress_metrics(client_id, metric_date);

INSERT INTO roles (code, name)
VALUES
    ('ADMIN', 'Administrator'),
    ('COACH', 'Coach'),
    ('CLIENT', 'Client')
ON CONFLICT (code) DO NOTHING;
