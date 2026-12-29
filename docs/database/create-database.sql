-- Скрипт создания базы данных Fitnes Guru (PostgreSQL)
CREATE DATABASE fitness_db;
\connect fitness_db
-- 1. Перечислимые типы
CREATE TYPE billing_period AS ENUM ('one_time', 'month');
CREATE TYPE coach_moderation_status AS ENUM ('draft',
  'pending', 'approved', 'rejected', 'blocked');
CREATE TYPE coach_work_format AS ENUM ('online', 'offline',
  'hybrid');
CREATE TYPE engagement_status AS ENUM ('requested',
  'pending_payment', 'active', 'paused', 'completed',
  'canceled', 'rejected', 'disputed');
CREATE TYPE payment_kind AS ENUM ('client_plan',
  'platform_subscription', 'coach_offer');
CREATE TYPE payment_provider AS ENUM ('mock', 'stripe');
CREATE TYPE platform_subscription_status AS ENUM ('active',
  'past_due', 'canceled', 'expired');
-- 2. Таблицы, первичные и внешние ключи, ограничения
-- Таблица exercises: библиотека упражнений
CREATE TABLE exercises (
  id bigserial PRIMARY KEY,
  muscle_group varchar(64) NOT NULL DEFAULT 'other',
  name varchar(150) NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  instruction_text text,
  media_image_url text,
  media_video_url text,
  load_type varchar(32) NOT NULL DEFAULT 'weighted'
);
-- Таблица moderation_settings: настройки модерации
CREATE TABLE moderation_settings (
  id smallint DEFAULT 1 PRIMARY KEY,
  auto_approve boolean NOT NULL DEFAULT true,
  check_contacts boolean NOT NULL DEFAULT true,
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT moderation_settings_single_row CHECK (id = 1)
);
-- Таблица platform_plans: тарифы размещения в каталоге
CREATE TABLE platform_plans (
  id serial PRIMARY KEY,
  code varchar(32) NOT NULL,
  name varchar(100) NOT NULL,
  price integer NOT NULL, -- копейки
  currency varchar(3) NOT NULL DEFAULT 'byn',
  period smallint NOT NULL DEFAULT 30, -- дней
  catalog_priority smallint NOT NULL DEFAULT 0,
  has_badge boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  CONSTRAINT platform_plans_period_check CHECK (period >
    0),
  CONSTRAINT platform_plans_price_check CHECK (price >
    0)
);
-- Таблица roles: справочник ролей
CREATE TABLE roles (
  id bigserial PRIMARY KEY,
  code varchar(32) NOT NULL UNIQUE,
  name varchar(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Таблица specializations: направления тренировок
CREATE TABLE specializations (
  id serial PRIMARY KEY,
  code varchar(50) NOT NULL,
  name varchar(100) NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0
);
-- Таблица stop_words: стоп-слова
CREATE TABLE stop_words (
  id bigserial PRIMARY KEY,
  phrase varchar(100) NOT NULL UNIQUE,
  action varchar(10) NOT NULL DEFAULT 'block',
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT stop_words_action_check CHECK (action IN
    ('block', 'review'))
);
-- Таблица users: учетные записи
CREATE TABLE users (
  id bigserial PRIMARY KEY,
  email varchar(255) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  birth_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  gender varchar(16),
  google_sub varchar(255) UNIQUE
);
-- Таблица google_calendar_connections: подключения Google Календаря
CREATE TABLE google_calendar_connections (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE
    CASCADE,
  refresh_token_encrypted text NOT NULL, -- AES-256-GCM
  calendar_id varchar(255),
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Таблица client_profiles: анкеты клиентов
CREATE TABLE client_profiles (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE
    CASCADE,
  training_goal text,
  height numeric(5,2), -- см
  weight numeric(5,2), -- кг
  updated_at timestamptz NOT NULL DEFAULT now(),
  photo_url text
);
-- Таблица client_programs: программы тренировок
CREATE TABLE client_programs (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  coach_id bigint REFERENCES users(id) ON DELETE SET NULL,
  name varchar(150) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'active',
  starts_on date,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_program_status_chk CHECK (status IN
    ('draft', 'active', 'archived'))
);
-- Таблица client_training_days: дни тренировок клиента
CREATE TABLE client_training_days (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  weekday_code smallint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT client_training_days_weekday_code_check CHECK
    ((weekday_code >= 1) AND (weekday_code <= 7)),
  CONSTRAINT client_training_days_client_weekday_key UNIQUE
    (client_id, weekday_code)
);
-- Таблица coach_clients: текущий тренер клиента
CREATE TABLE coach_clients (
  coach_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  client_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE
    CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coach_client_not_same CHECK (coach_id <>
    client_id)
);
-- Таблица coach_messages: сообщения чата
CREATE TABLE coach_messages (
  id bigserial PRIMARY KEY,
  coach_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  sender_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz(6),
  media_kind varchar(5),
  media_file varchar(80),
  media_width integer,
  media_height integer,
  task_title varchar(200),
  task_date date,
  CONSTRAINT coach_messages_media_kind_check CHECK (media_kind
    IN ('photo', 'video'))
);
-- Таблица coach_notes: заметки тренера
CREATE TABLE coach_notes (
  id bigserial PRIMARY KEY,
  coach_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  title varchar(200) NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Таблица coach_profiles: карточки тренеров
CREATE TABLE coach_profiles (
  user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE
    CASCADE,
  photo_url text,
  achievements text NOT NULL DEFAULT '',
  age smallint, -- полных лет
  updated_at timestamptz NOT NULL DEFAULT now(),
  bio text,
  city varchar(100),
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  experience smallint, -- полных лет
  headline varchar(160),
  moderated_at timestamptz(6),
  moderated_by bigint REFERENCES users(id) ON DELETE SET NULL,
  moderation_comment text,
  moderation_status coach_moderation_status NOT NULL DEFAULT
    'draft'::coach_moderation_status,
  rating_avg numeric(3,2),
  reviews_count integer NOT NULL DEFAULT 0,
  submitted_at timestamptz(6),
  work_format coach_work_format NOT NULL DEFAULT
    'online'::coach_work_format,
  client_limit smallint NOT NULL DEFAULT 10,
  CONSTRAINT chk_coach_profiles_client_limit CHECK
    ((client_limit >= 1) AND (client_limit <= 200)),
  CONSTRAINT coach_profiles_age_check CHECK ((age
    IS NULL) OR ((age >= 16) AND (age <= 100))),
  CONSTRAINT coach_profiles_experience_check CHECK
    ((experience IS NULL) OR ((experience >= 0)
    AND (experience <= 70))),
  CONSTRAINT coach_profiles_rating_avg_check CHECK
    ((rating_avg IS NULL) OR ((rating_avg >= 1) AND
    (rating_avg <= 5))),
  CONSTRAINT coach_profiles_reviews_count_check CHECK
    (reviews_count >= 0)
);
-- Таблица coach_certificates: сертификаты тренера
CREATE TABLE coach_certificates (
  id bigserial PRIMARY KEY,
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  title varchar(200) NOT NULL,
  issuer varchar(200),
  issued_year smallint,
  file_url text,
  is_verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz(6),
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  CONSTRAINT coach_certificates_issued_year_check CHECK
    ((issued_year IS NULL) OR ((issued_year >= 1950) AND
    (issued_year <= 2100)))
);
-- Таблица coach_offers: тарифы тренера
CREATE TABLE coach_offers (
  id bigserial PRIMARY KEY,
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  title varchar(150) NOT NULL,
  description text,
  price integer NOT NULL, -- копейки
  currency varchar(3) NOT NULL DEFAULT 'byn',
  billing_period billing_period NOT NULL DEFAULT
    'month'::billing_period,
  duration smallint, -- недель
  sessions_per_week smallint,
  includes_training boolean NOT NULL DEFAULT true,
  includes_nutrition boolean NOT NULL DEFAULT false,
  includes_chat boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  CONSTRAINT coach_offers_duration_check CHECK
    ((duration IS NULL) OR ((duration >= 1) AND
    (duration <= 104))),
  CONSTRAINT coach_offers_price_check CHECK (price > 0),
  CONSTRAINT coach_offers_sessions_check CHECK
    ((sessions_per_week IS NULL) OR ((sessions_per_week >= 1)
    AND (sessions_per_week <= 14)))
);
-- Таблица coach_engagements: сотрудничество клиента и тренера
CREATE TABLE coach_engagements (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  offer_id bigint REFERENCES coach_offers(id) ON DELETE SET
    NULL,
  status engagement_status NOT NULL DEFAULT 'requested',
  offer_title_snapshot varchar(150) NOT NULL,
  price_snapshot integer NOT NULL, -- копейки
  currency_snapshot varchar(3) NOT NULL,
  billing_period_snapshot billing_period NOT NULL,
  includes_training_snapshot boolean NOT NULL,
  includes_nutrition_snapshot boolean NOT NULL,
  includes_chat_snapshot boolean NOT NULL,
  client_message text,
  coach_response text,
  requested_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  accepted_at timestamptz(6),
  started_at timestamptz(6),
  current_period_end timestamptz(6),
  ended_at timestamptz(6),
  end_reason text,
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  reminder_sent_at timestamptz(6),
  CONSTRAINT coach_engagements_not_self_check CHECK (client_id
    <> coach_id),
  CONSTRAINT coach_engagements_price_check CHECK
    (price_snapshot >= 0)
);
-- Таблица coach_platform_subscriptions: оплаченные размещения
CREATE TABLE coach_platform_subscriptions (
  id bigserial PRIMARY KEY,
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  plan_id integer NOT NULL REFERENCES platform_plans(id) ON
    DELETE RESTRICT,
  status platform_subscription_status NOT NULL DEFAULT
    'active',
  current_period_start timestamptz(6) NOT NULL,
  current_period_end timestamptz(6) NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  reminder_sent_at timestamptz(6),
  CONSTRAINT coach_platform_subs_period_check CHECK
    (current_period_end > current_period_start)
);
-- Таблица coach_reviews: отзывы о тренерах
CREATE TABLE coach_reviews (
  id bigserial PRIMARY KEY,
  engagement_id bigint NOT NULL REFERENCES
    coach_engagements(id) ON DELETE CASCADE,
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  rating smallint NOT NULL,
  text text,
  is_hidden boolean NOT NULL DEFAULT false,
  hidden_reason text,
  created_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  updated_at timestamptz(6) NOT NULL DEFAULT
    CURRENT_TIMESTAMP,
  coach_reply text,
  coach_replied_at timestamptz(6),
  CONSTRAINT coach_reviews_rating_check CHECK ((rating >= 1)
    AND (rating <= 5))
);
-- Таблица coach_specializations: направления тренера
CREATE TABLE coach_specializations (
  coach_id bigint NOT NULL REFERENCES coach_profiles(user_id)
    ON DELETE CASCADE,
  specialization_id integer NOT NULL REFERENCES
    specializations(id) ON DELETE CASCADE,
  PRIMARY KEY (coach_id, specialization_id)
);
-- Таблица foods: продукты
CREATE TABLE foods (
  id bigserial PRIMARY KEY,
  owner_id bigint REFERENCES users(id) ON DELETE CASCADE,
  name varchar(120) NOT NULL,
  calories integer NOT NULL,
  protein numeric(5,1) NOT NULL DEFAULT 0, -- г на 100 г
  fat numeric(5,1) NOT NULL DEFAULT 0, -- г на 100 г
  carbs numeric(5,1) NOT NULL DEFAULT 0, -- г на 100 г
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT foods_calories_check CHECK ((calories >= 0) AND
    (calories <= 1000)),
  CONSTRAINT foods_carbs_check CHECK ((carbs >= 0) AND
    (carbs <= 100)),
  CONSTRAINT foods_fat_check CHECK ((fat >= 0) AND (fat
    <= 100)),
  CONSTRAINT foods_protein_check CHECK ((protein >= 0) AND
    (protein <= 100))
);
-- Таблица moderation_events: журнал модерации
CREATE TABLE moderation_events (
  id bigserial PRIMARY KEY,
  entity varchar(20) NOT NULL,
  entity_id bigint NOT NULL,
  user_id bigint REFERENCES users(id) ON DELETE CASCADE,
  title varchar(200) NOT NULL DEFAULT '',
  decision varchar(10) NOT NULL,
  reason text,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
-- Таблица nutrition_plans: нормы питания
CREATE TABLE nutrition_plans (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  coach_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  calories integer,
  protein integer, -- г в день
  fat integer, -- г в день
  carbs integer, -- г в день
  comment varchar(1000),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT nutrition_plans_client_id_coach_id_key UNIQUE
    (client_id, coach_id)
);
-- Таблица nutrition_plan_items: меню на неделю
CREATE TABLE nutrition_plan_items (
  id bigserial PRIMARY KEY,
  plan_id bigint NOT NULL REFERENCES nutrition_plans(id) ON
    DELETE CASCADE,
  weekday smallint NOT NULL,
  meal varchar(10) NOT NULL,
  "position" smallint NOT NULL DEFAULT 0,
  food_id bigint REFERENCES foods(id) ON DELETE SET NULL,
  name varchar(120) NOT NULL,
  portion_size integer NOT NULL, -- г
  calories integer NOT NULL,
  protein numeric(6,1) NOT NULL DEFAULT 0, -- г
  fat numeric(6,1) NOT NULL DEFAULT 0, -- г
  carbs numeric(6,1) NOT NULL DEFAULT 0, -- г
  CONSTRAINT nutrition_plan_items_portion_size_check CHECK ((portion_size >=
    1) AND (portion_size <= 5000)),
  CONSTRAINT nutrition_plan_items_meal_check CHECK (meal IN
    ('breakfast', 'lunch', 'snack', 'dinner')),
  CONSTRAINT nutrition_plan_items_weekday_check CHECK
    ((weekday >= 1) AND (weekday <= 7))
);
-- Таблица food_entries: дневник питания
CREATE TABLE food_entries (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  meal_type varchar(32) NOT NULL DEFAULT 'meal',
  name varchar(200) NOT NULL,
  calories integer NOT NULL,
  protein numeric(6,1), -- г
  fat numeric(6,1), -- г
  carbs numeric(6,1), -- г
  created_at timestamptz NOT NULL DEFAULT now(),
  food_id bigint REFERENCES foods(id) ON DELETE SET NULL,
  portion_size integer, -- г
  plan_item_id bigint REFERENCES nutrition_plan_items(id) ON
    DELETE SET NULL,
  CONSTRAINT food_entries_calories_check CHECK (calories >= 0)
);
-- Таблица payments: платежи
CREATE TABLE payments (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  amount integer NOT NULL, -- копейки
  currency varchar(3) NOT NULL DEFAULT 'usd',
  product_code varchar(64) NOT NULL,
  product_name varchar(200) NOT NULL,
  status varchar(32) NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  coach_subscription_id bigint REFERENCES
    coach_platform_subscriptions(id) ON DELETE SET NULL,
  engagement_id bigint REFERENCES coach_engagements(id) ON
    DELETE SET NULL,
  kind payment_kind NOT NULL,
  paid_at timestamptz(6),
  payee_coach_id bigint REFERENCES users(id) ON DELETE SET
    NULL,
  provider payment_provider NOT NULL DEFAULT
    'mock'::payment_provider,
  provider_payment_id varchar(255),
  CONSTRAINT payments_amount_check CHECK (amount >
    0),
  CONSTRAINT payments_status_chk CHECK (status IN ('pending',
    'paid', 'failed', 'canceled', 'expired', 'refunded'))
);
-- Таблица progress_metrics: замеры тела
CREATE TABLE progress_metrics (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  metric_date date NOT NULL DEFAULT CURRENT_DATE,
  age smallint, -- полных лет
  weight numeric(5,2), -- кг
  chest numeric(5,2), -- см
  waist numeric(5,2), -- см
  hips numeric(5,2), -- см
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  height numeric(5,2) -- см
);
-- Таблица push_subscriptions: подписки на push-уведомления
CREATE TABLE push_subscriptions (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  endpoint text NOT NULL,
  wp_key text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Таблица user_notifications: уведомления
CREATE TABLE user_notifications (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);
-- Таблица user_roles: роли пользователей
CREATE TABLE user_roles (
  user_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  role_id bigint NOT NULL REFERENCES roles(id) ON DELETE
    CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role_id)
);
-- Таблица user_workouts: свои тренировки клиента
CREATE TABLE user_workouts (
  id bigserial PRIMARY KEY,
  author_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  title varchar(100) NOT NULL,
  description varchar(500),
  status varchar(10) NOT NULL DEFAULT 'private',
  status_comment text,
  source_id bigint REFERENCES user_workouts(id) ON DELETE SET
    NULL,
  copies_count integer NOT NULL DEFAULT 0,
  published_at timestamptz(6),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT user_workouts_status_check CHECK (status IN
    ('private', 'review', 'public', 'rejected'))
);
-- Таблица client_tasks: назначенные упражнения
CREATE TABLE client_tasks (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  planned_weekday smallint,
  title varchar(200) NOT NULL,
  description text,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  coach_comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  exercise_name varchar(150),
  planned_weight numeric(6,2), -- кг
  planned_sets smallint,
  planned_reps smallint,
  actual_weight numeric(6,2), -- кг
  actual_sets smallint,
  actual_reps smallint,
  exercise_id bigint REFERENCES exercises(id) ON DELETE SET
    NULL,
  program_id bigint REFERENCES client_programs(id) ON DELETE
    SET NULL,
  valid_from date,
  valid_until date,
  user_workout_id bigint REFERENCES user_workouts(id) ON
    DELETE SET NULL
);
-- Таблица client_task_comments: комментарии тренера
CREATE TABLE client_task_comments (
  id bigserial PRIMARY KEY,
  task_id bigint NOT NULL REFERENCES client_tasks(id) ON
    DELETE CASCADE,
  coach_id bigint REFERENCES users(id) ON DELETE SET NULL,
  comment_text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Таблица user_workout_items: упражнения своей тренировки
CREATE TABLE user_workout_items (
  id bigserial PRIMARY KEY,
  workout_id bigint NOT NULL REFERENCES user_workouts(id) ON
    DELETE CASCADE,
  "position" smallint NOT NULL,
  exercise_id bigint NOT NULL REFERENCES exercises(id),
  sets smallint NOT NULL,
  reps smallint NOT NULL,
  weight smallint -- кг
);
-- Таблица workout_logs: история выполнения
CREATE TABLE workout_logs (
  id bigserial PRIMARY KEY,
  client_id bigint NOT NULL REFERENCES users(id) ON DELETE
    CASCADE,
  task_id bigint REFERENCES client_tasks(id) ON DELETE SET
    NULL,
  exercise_id bigint REFERENCES exercises(id) ON DELETE SET
    NULL,
  exercise_name varchar(200) NOT NULL,
  performed_on date NOT NULL,
  weight numeric(6,2), -- кг
  sets smallint,
  reps smallint,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  set_details jsonb,
  CONSTRAINT workout_logs_task_day_key UNIQUE (task_id,
    performed_on)
);
-- Таблица user_sessions: сессии пользователей
CREATE TABLE user_sessions (
  sid varchar NOT NULL PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
-- 3. Индексы
CREATE UNIQUE INDEX coach_reviews_engagement_id_key ON
  coach_reviews (engagement_id);
CREATE INDEX idx_client_programs_client ON client_programs
  (client_id);
CREATE INDEX idx_client_task_comments_task ON
  client_task_comments (task_id, created_at DESC);
CREATE INDEX idx_client_tasks_client ON client_tasks
  (client_id);
CREATE INDEX idx_client_tasks_client_program ON client_tasks
  (client_id, program_id);
CREATE INDEX idx_client_tasks_user_workout ON client_tasks
  (user_workout_id);
CREATE INDEX idx_coach_certificates_coach ON
  coach_certificates (coach_id);
CREATE INDEX idx_coach_clients_coach ON coach_clients
  (coach_id);
CREATE INDEX idx_coach_engagements_client_status ON
  coach_engagements (client_id, status);
CREATE INDEX idx_coach_engagements_coach_status ON
  coach_engagements (coach_id, status);
CREATE INDEX idx_coach_messages_pair ON coach_messages
  (coach_id, client_id, created_at);
CREATE INDEX idx_coach_messages_unread ON coach_messages
  (coach_id, client_id, sender_id) WHERE (read_at IS NULL);
CREATE INDEX idx_coach_notes_coach ON coach_notes (coach_id,
  updated_at DESC);
CREATE INDEX idx_coach_offers_coach_active ON coach_offers
  (coach_id, is_active);
CREATE INDEX idx_coach_platform_subs_coach_period ON
  coach_platform_subscriptions (coach_id, current_period_end
  DESC);
CREATE INDEX idx_coach_platform_subs_status_period ON
  coach_platform_subscriptions (status, current_period_end);
CREATE INDEX idx_coach_profiles_moderation ON coach_profiles
  (moderation_status);
CREATE INDEX idx_coach_reviews_coach_created ON coach_reviews
  (coach_id, created_at DESC);
CREATE INDEX idx_coach_specializations_spec ON
  coach_specializations (specialization_id);
CREATE UNIQUE INDEX idx_food_entries_plan_item ON food_entries
  (user_id, entry_date, plan_item_id);
CREATE INDEX idx_food_entries_user_date ON food_entries
  (user_id, entry_date DESC);
CREATE UNIQUE INDEX idx_foods_owner_name ON foods
  (COALESCE(owner_id, 0::bigint), lower((name)));
CREATE INDEX idx_moderation_events_created ON
  moderation_events (created_at DESC);
CREATE INDEX idx_nutrition_plan_items_plan ON
  nutrition_plan_items (plan_id, weekday, "position");
CREATE INDEX idx_payments_coach_subscription ON payments
  (coach_subscription_id);
CREATE INDEX idx_payments_engagement ON payments
  (engagement_id);
CREATE INDEX idx_payments_payee_coach ON payments
  (payee_coach_id);
CREATE INDEX idx_payments_status ON payments (status);
CREATE INDEX idx_payments_user_id ON payments (user_id);
CREATE INDEX idx_progress_metrics_client_date ON
  progress_metrics (client_id, metric_date);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions
  (user_id);
CREATE INDEX idx_user_notifications_unread ON
  user_notifications (user_id) WHERE (read_at IS NULL);
CREATE INDEX idx_user_notifications_user_created ON
  user_notifications (user_id, created_at DESC);
CREATE INDEX idx_user_roles_role_id ON user_roles (role_id);
CREATE INDEX idx_user_workout_items_workout ON
  user_workout_items (workout_id, "position");
CREATE INDEX idx_user_workouts_author ON user_workouts
  (author_id, updated_at DESC);
CREATE INDEX idx_user_workouts_status ON user_workouts
  (status, published_at DESC);
CREATE INDEX idx_workout_logs_client_day ON workout_logs
  (client_id, performed_on);
CREATE UNIQUE INDEX platform_plans_code_key ON platform_plans
  (code);
CREATE UNIQUE INDEX push_subscriptions_endpoint_key ON
  push_subscriptions (endpoint);
CREATE UNIQUE INDEX specializations_code_key ON
  specializations (code);
CREATE UNIQUE INDEX uq_client_training_days_client_weekday ON
  client_training_days (client_id, weekday_code) WHERE
  (weekday_code IS NOT NULL);
CREATE UNIQUE INDEX uq_coach_engagements_one_current_coach ON
  coach_engagements (client_id) WHERE status IN ('active',
  'paused', 'disputed');
CREATE UNIQUE INDEX uq_coach_engagements_one_open_per_pair ON
  coach_engagements (client_id, coach_id) WHERE status IN
  ('requested', 'pending_payment', 'active', 'paused',
  'disputed');
CREATE UNIQUE INDEX uq_coach_platform_subs_one_current ON
  coach_platform_subscriptions (coach_id) WHERE status IN
  ('active', 'past_due');
CREATE UNIQUE INDEX uq_payments_provider_payment_id ON
  payments (provider, provider_payment_id);
CREATE INDEX "IDX_session_expire" ON user_sessions (expire);
-- 4. Начальные данные справочников
INSERT INTO roles (code, name) VALUES ('ADMIN',
  'Administrator'),
  ('COACH', 'Coach'), ('CLIENT', 'Client');
INSERT INTO platform_plans (code, name, price,
  has_badge,
  catalog_priority, sort_order) VALUES
  ('listing_basic', 'Размещение', 3000, false, 0, 10),
  ('listing_pro', 'Продвижение', 6000, true, 10, 20);
INSERT INTO moderation_settings (id) VALUES (1);
INSERT INTO specializations (code, name, sort_order) VALUES
  ('weight_loss', 'Похудение', 10),
  ('muscle_gain', 'Набор мышечной массы', 20),
  ('strength', 'Сила', 30),
  ('endurance', 'Выносливость', 40),
  ('functional', 'Функциональный тренинг', 50),
  ('mobility', 'Растяжка и мобильность', 60),
  ('rehabilitation', 'Реабилитация после травм', 70),
  ('home_workouts', 'Тренировки дома', 80),
  ('beginners', 'Для начинающих', 90),
  ('competition', 'Подготовка к соревнованиям', 100),
  ('nutrition', 'Питание', 110);
