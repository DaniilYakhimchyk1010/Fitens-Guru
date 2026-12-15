/**
 * Исторические «runtime-миграции» (идемпотентные ALTER/CREATE IF NOT EXISTS).
 * Приводят старые базы к актуальной схеме. Новые изменения схемы делаются
 * только через Prisma Migrate (backend/prisma/migrations), не здесь.
 */
async function ensureLegacySchema(pool) {
  await pool.query("ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS birth_date DATE");
  await pool.query("ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS gender VARCHAR(16)");
  await pool.query(
    "ALTER TABLE IF EXISTS progress_metrics ADD COLUMN IF NOT EXISTS age_years SMALLINT"
  );
  await pool.query(
    "ALTER TABLE IF EXISTS progress_metrics ADD COLUMN IF NOT EXISTS height_cm NUMERIC(5,2)"
  );
  await pool.query(`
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
    ADD COLUMN IF NOT EXISTS actual_reps SMALLINT
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ADD COLUMN IF NOT EXISTS instruction_text TEXT,
    ADD COLUMN IF NOT EXISTS media_image_url TEXT,
    ADD COLUMN IF NOT EXISTS media_video_url TEXT
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ADD COLUMN IF NOT EXISTS muscle_group VARCHAR(64)
  `);
  await pool.query(`
    UPDATE exercises
    SET muscle_group = 'other'
    WHERE muscle_group IS NULL OR muscle_group = ''
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ALTER COLUMN muscle_group SET DEFAULT 'other'
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ALTER COLUMN muscle_group SET NOT NULL
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ADD COLUMN IF NOT EXISTS load_type VARCHAR(32)
  `);
  await pool.query(`
    UPDATE exercises
    SET load_type = 'weighted'
    WHERE load_type IS NULL OR load_type = ''
  `);
  await pool.query(`
    UPDATE exercises
    SET load_type = 'cardio'
    WHERE muscle_group = 'cardio'
      AND load_type = 'weighted'
  `);
  await pool.query(`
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
        OR name ILIKE '%bodyweight%'
        OR name ILIKE '%вес тела%'
      )
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ALTER COLUMN load_type SET DEFAULT 'weighted'
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS exercises
    ALTER COLUMN load_type SET NOT NULL
  `);
  await pool.query(`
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
  `);
  await pool.query(`
    UPDATE client_tasks
    SET planned_weekday = EXTRACT(ISODOW FROM planned_day)::SMALLINT
    WHERE planned_weekday IS NULL AND planned_day IS NOT NULL
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS client_tasks
    ADD COLUMN IF NOT EXISTS program_id BIGINT REFERENCES client_programs(id) ON DELETE SET NULL
  `);
  await pool.query(`ALTER TABLE IF EXISTS client_tasks ADD COLUMN IF NOT EXISTS valid_from DATE`);
  await pool.query(`ALTER TABLE IF EXISTS client_tasks ADD COLUMN IF NOT EXISTS valid_until DATE`);
  await pool.query(`
    UPDATE client_tasks t
    SET program_id = sub.id
    FROM (
      SELECT DISTINCT ON (client_id) id, client_id
      FROM client_programs
      ORDER BY client_id, id DESC
    ) sub
    WHERE t.client_id = sub.client_id
      AND t.program_id IS NULL
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS client_training_days (
      id BIGSERIAL PRIMARY KEY,
      client_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      training_day DATE,
      weekday_code SMALLINT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT client_training_days_weekday_chk CHECK (weekday_code IS NULL OR (weekday_code BETWEEN 1 AND 7))
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS client_task_comments (
      id BIGSERIAL PRIMARY KEY,
      task_id BIGINT NOT NULL REFERENCES client_tasks(id) ON DELETE CASCADE,
      coach_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      comment_text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_client_task_comments_task
    ON client_task_comments (task_id, created_at DESC)
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS client_training_days
    ADD COLUMN IF NOT EXISTS weekday_code SMALLINT
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS client_training_days
    ALTER COLUMN training_day DROP NOT NULL
  `);
  await pool.query(`
    UPDATE client_training_days
    SET weekday_code = EXTRACT(ISODOW FROM training_day)::SMALLINT
    WHERE weekday_code IS NULL AND training_day IS NOT NULL
  `);
  await pool.query(`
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
    )
  `);
  await pool.query(`
    DELETE FROM client_training_days
    WHERE weekday_code IS NULL
  `);
  await pool.query(`
    ALTER TABLE IF EXISTS client_training_days
    ALTER COLUMN weekday_code SET NOT NULL
  `);
  await pool.query(`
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
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_client_training_days_client_day
    ON client_training_days (client_id, training_day)
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_client_training_days_client_weekday
    ON client_training_days (client_id, weekday_code)
    WHERE weekday_code IS NOT NULL
  `);

  const { rows: coachClientsTableRows } = await pool.query(`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'coach_clients'
    ) AS exists
  `);
  if (coachClientsTableRows[0]?.exists) {
    await pool.query(`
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
    `);
    await pool.query(`DROP INDEX IF EXISTS idx_coach_clients_client`);
    await pool.query(
      `CREATE INDEX IF NOT EXISTS idx_coach_clients_coach ON coach_clients (coach_id)`
    );
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      currency VARCHAR(3) NOT NULL DEFAULT 'usd',
      product_code VARCHAR(64) NOT NULL DEFAULT 'coach_subscription',
      product_name VARCHAR(200) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      stripe_checkout_session_id VARCHAR(255) UNIQUE,
      stripe_payment_intent_id VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT payments_status_chk CHECK (
        status IN ('pending', 'paid', 'failed', 'canceled', 'expired')
      )
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments (user_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_payments_status ON payments (status)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS food_entries (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
      meal_type VARCHAR(32) NOT NULL DEFAULT 'meal',
      name VARCHAR(200) NOT NULL,
      calories INTEGER NOT NULL CHECK (calories >= 0),
      protein_g NUMERIC(6,1),
      fat_g NUMERIC(6,1),
      carbs_g NUMERIC(6,1),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_food_entries_user_date ON food_entries (user_id, entry_date DESC)`
  );

  // Meal plans removed from product: drop leftover table if present.
  await pool.query(`DROP TABLE IF EXISTS meal_plans`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS coach_messages (
      id BIGSERIAL PRIMARY KEY,
      coach_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      client_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_coach_messages_pair ON coach_messages (coach_id, client_id, created_at)`
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS coach_notes (
      id BIGSERIAL PRIMARY KEY,
      coach_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(200) NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_coach_notes_coach ON coach_notes (coach_id, updated_at DESC)`
  );

  await pool.query(`ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255)`);
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_google_sub_key'
      ) THEN
        ALTER TABLE users ADD CONSTRAINT users_google_sub_key UNIQUE (google_sub);
      END IF;
    END $$;
  `);
  await pool.query(
    `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_refresh_token TEXT`
  );
  await pool.query(
    `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_access_token TEXT`
  );
  await pool.query(
    `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_token_expiry TIMESTAMPTZ`
  );
  await pool.query(
    `ALTER TABLE IF EXISTS users ADD COLUMN IF NOT EXISTS google_calendar_id VARCHAR(255)`
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS coach_profiles (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      photo_url TEXT,
      achievements TEXT NOT NULL DEFAULT '',
      age_years SMALLINT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`
    INSERT INTO coach_profiles (user_id)
    SELECT u.id
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id
    WHERE r.code = 'COACH'
    ON CONFLICT (user_id) DO NOTHING
  `);

  await pool.query(`
    ALTER TABLE IF EXISTS client_profiles
    ADD COLUMN IF NOT EXISTS photo_url TEXT
  `);

  // 018_users_telegram.sql: раньше применялась только через database/init.
  await pool.query(`
    ALTER TABLE IF EXISTS users
    ADD COLUMN IF NOT EXISTS telegram_id BIGINT UNIQUE
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_users_telegram_id ON users (telegram_id)
    WHERE telegram_id IS NOT NULL
  `);
}

module.exports = { ensureLegacySchema };
