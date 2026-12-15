# План миграции (cleanup)

Выполнять на стенде с бэкапом. Скрипт ниже — ориентир; не запускать без ревью.

## Фаза 0 — подготовка

1. `pg_dump` текущей БД.
2. Убедиться, что в коде нет SELECT/INSERT в удаляемые объекты (grep по репозиториям).
3. Обновить JOIN-запросы: имя упражнения только из `exercises`.

## Фаза 1 — данные

```sql
-- опционально: заполнить пробелы перед NOT NULL
UPDATE client_tasks
SET planned_weekday = EXTRACT(ISODOW FROM planned_day)::SMALLINT
WHERE planned_weekday IS NULL AND planned_day IS NOT NULL;

DELETE FROM client_training_days WHERE weekday_code IS NULL;
```

## Фаза 2 — снять FK и столбцы

```sql
ALTER TABLE client_tasks DROP COLUMN IF EXISTS program_item_id;
ALTER TABLE client_tasks DROP COLUMN IF EXISTS exercise_name;
ALTER TABLE client_tasks DROP COLUMN IF EXISTS planned_day;

ALTER TABLE client_programs DROP COLUMN IF EXISTS template_id;

ALTER TABLE client_training_days DROP COLUMN IF EXISTS training_day;

ALTER TABLE progress_metrics DROP COLUMN IF EXISTS age_years;

ALTER TABLE exercises DROP COLUMN IF EXISTS training_type_id;
ALTER TABLE exercises DROP COLUMN IF EXISTS difficulty_level;
```

## Фаза 3 — удалить мёртвые таблицы

```sql
DROP TABLE IF EXISTS program_template_items;
DROP TABLE IF EXISTS program_templates;
DROP TABLE IF EXISTS client_program_items;
DROP TABLE IF EXISTS progress_stats;
DROP TABLE IF EXISTS training_types;
DROP TABLE IF EXISTS meal_plans; -- уже выполняется в backend/src/server.js при старте
```

## Фаза 4 — вынос Google Calendar токенов

```sql
CREATE TABLE IF NOT EXISTS user_google_calendar_tokens (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  refresh_token TEXT,
  access_token TEXT,
  token_expiry TIMESTAMPTZ,
  calendar_id VARCHAR(255),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO user_google_calendar_tokens (user_id, refresh_token, access_token, token_expiry, calendar_id)
SELECT id, google_calendar_refresh_token, google_calendar_access_token,
       google_calendar_token_expiry, google_calendar_id
FROM users
WHERE google_calendar_refresh_token IS NOT NULL
   OR google_calendar_access_token IS NOT NULL
   OR google_calendar_id IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

-- после переключения репозитория:
-- ALTER TABLE users DROP COLUMN google_calendar_refresh_token, ...;
```

## Фаза 5 — ограничения качества

```sql
ALTER TABLE exercises
  ADD CONSTRAINT exercises_load_type_chk
  CHECK (load_type IN ('weighted', 'bodyweight', 'cardio'));

CREATE INDEX IF NOT EXISTS idx_client_tasks_client_weekday
  ON client_tasks (client_id, planned_weekday);
```

## Фаза 6 — синхронизация init

Обновить `database/init/000_full_schema.sql` под целевую модель, чтобы новые окружения не создавали legacy-объекты.
