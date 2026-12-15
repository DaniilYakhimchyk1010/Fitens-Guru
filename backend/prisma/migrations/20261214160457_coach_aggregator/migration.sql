-- Агрегатор тренеров: карточки и модерация, тарифы тренеров, подписка тренера
-- на платформу, сотрудничество клиент–тренер, отзывы, поддержка, онбординг клиента.
-- Структура сгенерирована Prisma (npm run db:new-migration), блоки «РУЧНАЯ ЧАСТЬ»
-- дописаны вручную: CHECK, частичные индексы, справочники, перенос данных.

-- CreateEnum
CREATE TYPE "coach_moderation_status" AS ENUM ('draft', 'pending', 'approved', 'rejected', 'blocked');

-- CreateEnum
CREATE TYPE "coach_work_format" AS ENUM ('online', 'offline', 'hybrid');

-- CreateEnum
CREATE TYPE "fitness_level" AS ENUM ('beginner', 'intermediate', 'advanced');

-- CreateEnum
CREATE TYPE "billing_period" AS ENUM ('one_time', 'month');

-- CreateEnum
CREATE TYPE "platform_subscription_status" AS ENUM ('active', 'past_due', 'canceled', 'expired');

-- CreateEnum
CREATE TYPE "engagement_status" AS ENUM ('requested', 'pending_payment', 'active', 'paused', 'completed', 'canceled', 'rejected', 'disputed');

-- CreateEnum
CREATE TYPE "support_ticket_category" AS ENUM ('payment', 'coach', 'client', 'technical', 'other');

-- CreateEnum
CREATE TYPE "support_ticket_status" AS ENUM ('open', 'in_progress', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "payment_kind" AS ENUM ('client_plan', 'platform_subscription', 'coach_offer');

-- CreateEnum
CREATE TYPE "payment_provider" AS ENUM ('mock', 'stripe');

-- AlterTable
ALTER TABLE "client_profiles" ADD COLUMN     "budget_max_cents" INTEGER,
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "fitness_level" "fitness_level",
ADD COLUMN     "onboarding_completed_at" TIMESTAMPTZ(6),
ADD COLUMN     "preferred_coach_gender" VARCHAR(16),
ADD COLUMN     "preferred_format" "coach_work_format";

-- AlterTable
ALTER TABLE "coach_profiles" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "city" VARCHAR(100),
ADD COLUMN     "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "experience_years" SMALLINT,
ADD COLUMN     "headline" VARCHAR(160),
ADD COLUMN     "languages" VARCHAR(32)[] DEFAULT ARRAY['ru']::VARCHAR(32)[],
ADD COLUMN     "moderated_at" TIMESTAMPTZ(6),
ADD COLUMN     "moderated_by" BIGINT,
ADD COLUMN     "moderation_comment" TEXT,
ADD COLUMN     "moderation_status" "coach_moderation_status" NOT NULL DEFAULT 'draft',
ADD COLUMN     "rating_avg" DECIMAL(3,2),
ADD COLUMN     "reviews_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "submitted_at" TIMESTAMPTZ(6),
ADD COLUMN     "work_format" "coach_work_format" NOT NULL DEFAULT 'online';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "coach_subscription_id" BIGINT,
ADD COLUMN     "engagement_id" BIGINT,
ADD COLUMN     "kind" "payment_kind" NOT NULL DEFAULT 'client_plan',
ADD COLUMN     "paid_at" TIMESTAMPTZ(6),
ADD COLUMN     "payee_coach_id" BIGINT,
ADD COLUMN     "platform_fee_cents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "provider" "payment_provider" NOT NULL DEFAULT 'mock',
ADD COLUMN     "provider_payment_id" VARCHAR(255),
ADD COLUMN     "refund_reason" TEXT,
ADD COLUMN     "refunded_at" TIMESTAMPTZ(6);

-- РУЧНАЯ ЧАСТЬ: существующие платежи создавались через Stripe Checkout.
UPDATE "payments" SET "provider" = 'stripe' WHERE "stripe_checkout_session_id" IS NOT NULL;
UPDATE "payments" SET "paid_at" = "updated_at" WHERE "status" = 'paid' AND "paid_at" IS NULL;

-- РУЧНАЯ ЧАСТЬ: новый статус платежа — возврат по спору.
ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_status_chk";
ALTER TABLE "payments" ADD CONSTRAINT "payments_status_chk"
  CHECK ("status" IN ('pending', 'paid', 'failed', 'canceled', 'expired', 'refunded'));

-- CreateTable
CREATE TABLE "specializations" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,

    CONSTRAINT "specializations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_specializations" (
    "coach_id" BIGINT NOT NULL,
    "specialization_id" INTEGER NOT NULL,

    CONSTRAINT "coach_specializations_pkey" PRIMARY KEY ("coach_id","specialization_id")
);

-- CreateTable
CREATE TABLE "client_goals" (
    "client_id" BIGINT NOT NULL,
    "specialization_id" INTEGER NOT NULL,

    CONSTRAINT "client_goals_pkey" PRIMARY KEY ("client_id","specialization_id")
);

-- CreateTable
CREATE TABLE "coach_certificates" (
    "id" BIGSERIAL NOT NULL,
    "coach_id" BIGINT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "issuer" VARCHAR(200),
    "issued_year" SMALLINT,
    "file_url" TEXT,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_plans" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "price_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'byn',
    "period_days" SMALLINT NOT NULL DEFAULT 30,
    "catalog_priority" SMALLINT NOT NULL DEFAULT 0,
    "has_badge" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_platform_subscriptions" (
    "id" BIGSERIAL NOT NULL,
    "coach_id" BIGINT NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "status" "platform_subscription_status" NOT NULL DEFAULT 'active',
    "current_period_start" TIMESTAMPTZ(6) NOT NULL,
    "current_period_end" TIMESTAMPTZ(6) NOT NULL,
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "canceled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_platform_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_offers" (
    "id" BIGSERIAL NOT NULL,
    "coach_id" BIGINT NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "price_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'byn',
    "billing_period" "billing_period" NOT NULL DEFAULT 'month',
    "duration_weeks" SMALLINT,
    "sessions_per_week" SMALLINT,
    "includes_training" BOOLEAN NOT NULL DEFAULT true,
    "includes_nutrition" BOOLEAN NOT NULL DEFAULT false,
    "includes_chat" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_engagements" (
    "id" BIGSERIAL NOT NULL,
    "client_id" BIGINT NOT NULL,
    "coach_id" BIGINT NOT NULL,
    "offer_id" BIGINT,
    "status" "engagement_status" NOT NULL DEFAULT 'requested',
    "offer_title_snapshot" VARCHAR(150) NOT NULL,
    "price_cents_snapshot" INTEGER NOT NULL,
    "currency_snapshot" VARCHAR(3) NOT NULL,
    "billing_period_snapshot" "billing_period" NOT NULL,
    "includes_training_snapshot" BOOLEAN NOT NULL,
    "includes_nutrition_snapshot" BOOLEAN NOT NULL,
    "includes_chat_snapshot" BOOLEAN NOT NULL,
    "client_message" TEXT,
    "coach_response" TEXT,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6),
    "current_period_end" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "end_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_engagements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coach_reviews" (
    "id" BIGSERIAL NOT NULL,
    "engagement_id" BIGINT NOT NULL,
    "coach_id" BIGINT NOT NULL,
    "client_id" BIGINT NOT NULL,
    "rating" SMALLINT NOT NULL,
    "text" TEXT,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "hidden_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coach_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" BIGSERIAL NOT NULL,
    "author_id" BIGINT NOT NULL,
    "engagement_id" BIGINT,
    "subject" VARCHAR(200) NOT NULL,
    "category" "support_ticket_category" NOT NULL DEFAULT 'other',
    "status" "support_ticket_status" NOT NULL DEFAULT 'open',
    "assigned_admin_id" BIGINT,
    "resolution" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_messages" (
    "id" BIGSERIAL NOT NULL,
    "ticket_id" BIGINT NOT NULL,
    "sender_id" BIGINT NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "specializations_code_key" ON "specializations"("code");

-- CreateIndex
CREATE INDEX "idx_coach_specializations_spec" ON "coach_specializations"("specialization_id");

-- CreateIndex
CREATE INDEX "idx_coach_certificates_coach" ON "coach_certificates"("coach_id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_plans_code_key" ON "platform_plans"("code");

-- CreateIndex
CREATE INDEX "idx_coach_platform_subs_coach_period" ON "coach_platform_subscriptions"("coach_id", "current_period_end" DESC);

-- CreateIndex
CREATE INDEX "idx_coach_platform_subs_status_period" ON "coach_platform_subscriptions"("status", "current_period_end");

-- CreateIndex
CREATE INDEX "idx_coach_offers_coach_active" ON "coach_offers"("coach_id", "is_active");

-- CreateIndex
CREATE INDEX "idx_coach_engagements_coach_status" ON "coach_engagements"("coach_id", "status");

-- CreateIndex
CREATE INDEX "idx_coach_engagements_client_status" ON "coach_engagements"("client_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "coach_reviews_engagement_id_key" ON "coach_reviews"("engagement_id");

-- CreateIndex
CREATE INDEX "idx_coach_reviews_coach_created" ON "coach_reviews"("coach_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_support_tickets_status_created" ON "support_tickets"("status", "created_at");

-- CreateIndex
CREATE INDEX "idx_support_tickets_author" ON "support_tickets"("author_id");

-- CreateIndex
CREATE INDEX "idx_support_ticket_messages_ticket" ON "support_ticket_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_coach_profiles_moderation" ON "coach_profiles"("moderation_status");

-- CreateIndex
CREATE INDEX "idx_payments_payee_coach" ON "payments"("payee_coach_id");

-- CreateIndex
CREATE INDEX "idx_payments_engagement" ON "payments"("engagement_id");

-- CreateIndex
CREATE INDEX "idx_payments_coach_subscription" ON "payments"("coach_subscription_id");

-- AddForeignKey
ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_moderated_by_fkey" FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_payee_coach_id_fkey" FOREIGN KEY ("payee_coach_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "coach_engagements"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_coach_subscription_id_fkey" FOREIGN KEY ("coach_subscription_id") REFERENCES "coach_platform_subscriptions"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_specializations" ADD CONSTRAINT "coach_specializations_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_specializations" ADD CONSTRAINT "coach_specializations_specialization_id_fkey" FOREIGN KEY ("specialization_id") REFERENCES "specializations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "client_goals" ADD CONSTRAINT "client_goals_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "client_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "client_goals" ADD CONSTRAINT "client_goals_specialization_id_fkey" FOREIGN KEY ("specialization_id") REFERENCES "specializations"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_certificates" ADD CONSTRAINT "coach_certificates_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_platform_subscriptions" ADD CONSTRAINT "coach_platform_subscriptions_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_platform_subscriptions" ADD CONSTRAINT "coach_platform_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "platform_plans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_offers" ADD CONSTRAINT "coach_offers_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "coach_offers"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_reviews" ADD CONSTRAINT "coach_reviews_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "coach_engagements"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_reviews" ADD CONSTRAINT "coach_reviews_coach_id_fkey" FOREIGN KEY ("coach_id") REFERENCES "coach_profiles"("user_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "coach_reviews" ADD CONSTRAINT "coach_reviews_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_admin_id_fkey" FOREIGN KEY ("assigned_admin_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "coach_engagements"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ============================================================================
-- РУЧНАЯ ЧАСТЬ: CHECK-ограничения (Prisma их не описывает в схеме)
-- ============================================================================

ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_experience_years_check"
  CHECK ("experience_years" IS NULL OR "experience_years" BETWEEN 0 AND 70);
ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_rating_avg_check"
  CHECK ("rating_avg" IS NULL OR "rating_avg" BETWEEN 1 AND 5);
ALTER TABLE "coach_profiles" ADD CONSTRAINT "coach_profiles_reviews_count_check"
  CHECK ("reviews_count" >= 0);

ALTER TABLE "client_profiles" ADD CONSTRAINT "client_profiles_budget_check"
  CHECK ("budget_max_cents" IS NULL OR "budget_max_cents" >= 0);

ALTER TABLE "coach_certificates" ADD CONSTRAINT "coach_certificates_issued_year_check"
  CHECK ("issued_year" IS NULL OR "issued_year" BETWEEN 1950 AND 2100);

ALTER TABLE "platform_plans" ADD CONSTRAINT "platform_plans_price_check" CHECK ("price_cents" > 0);
ALTER TABLE "platform_plans" ADD CONSTRAINT "platform_plans_period_check" CHECK ("period_days" > 0);

ALTER TABLE "coach_platform_subscriptions" ADD CONSTRAINT "coach_platform_subs_period_check"
  CHECK ("current_period_end" > "current_period_start");

ALTER TABLE "coach_offers" ADD CONSTRAINT "coach_offers_price_check" CHECK ("price_cents" > 0);
ALTER TABLE "coach_offers" ADD CONSTRAINT "coach_offers_sessions_check"
  CHECK ("sessions_per_week" IS NULL OR "sessions_per_week" BETWEEN 1 AND 14);
ALTER TABLE "coach_offers" ADD CONSTRAINT "coach_offers_duration_check"
  CHECK ("duration_weeks" IS NULL OR "duration_weeks" BETWEEN 1 AND 104);

ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_price_check"
  CHECK ("price_cents_snapshot" > 0);
ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_not_self_check"
  CHECK ("client_id" <> "coach_id");

ALTER TABLE "coach_reviews" ADD CONSTRAINT "coach_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "payments" ADD CONSTRAINT "payments_platform_fee_check"
  CHECK ("platform_fee_cents" >= 0 AND "platform_fee_cents" <= "amount_cents");

-- ============================================================================
-- РУЧНАЯ ЧАСТЬ: частичные уникальные индексы (бизнес-правила на уровне БД)
-- ============================================================================

-- У тренера одна текущая подписка на платформу.
CREATE UNIQUE INDEX "uq_coach_platform_subs_one_current"
  ON "coach_platform_subscriptions" ("coach_id")
  WHERE "status" IN ('active', 'past_due');

-- Нельзя открыть вторую незавершённую заявку/сотрудничество с тем же тренером.
CREATE UNIQUE INDEX "uq_coach_engagements_one_open_per_pair"
  ON "coach_engagements" ("client_id", "coach_id")
  WHERE "status" IN ('requested', 'pending_payment', 'active', 'paused', 'disputed');

-- У клиента один текущий тренер (заявок нескольким тренерам — можно).
CREATE UNIQUE INDEX "uq_coach_engagements_one_current_coach"
  ON "coach_engagements" ("client_id")
  WHERE "status" IN ('active', 'paused', 'disputed');

-- ============================================================================
-- РУЧНАЯ ЧАСТЬ: справочники и перенос данных
-- ============================================================================

INSERT INTO "specializations" ("code", "name", "sort_order") VALUES
  ('weight_loss',    'Похудение',                     10),
  ('muscle_gain',    'Набор мышечной массы',          20),
  ('strength',       'Сила',                          30),
  ('endurance',      'Выносливость',                  40),
  ('functional',     'Функциональный тренинг',        50),
  ('mobility',       'Растяжка и мобильность',        60),
  ('rehabilitation', 'Реабилитация после травм',      70),
  ('home_workouts',  'Тренировки дома',               80),
  ('beginners',      'Для начинающих',                90),
  ('competition',    'Подготовка к соревнованиям',   100),
  ('nutrition',      'Питание',                      110)
ON CONFLICT ("code") DO NOTHING;

-- Цены — учебные, меняются в таблице без изменения кода.
INSERT INTO "platform_plans"
  ("code", "name", "description", "price_cents", "currency", "period_days", "catalog_priority", "has_badge", "sort_order")
VALUES
  ('listing_basic', 'Размещение',
   'Карточка тренера в каталоге, приём заявок и оплат от клиентов', 3000, 'byn', 30, 0, false, 10),
  ('listing_pro', 'Продвижение',
   'Всё из «Размещения» + приоритет в выдаче каталога и значок «Рекомендуем»', 6000, 'byn', 30, 10, true, 20)
ON CONFLICT ("code") DO NOTHING;

-- Тренеры, которых раньше заводил администратор, считаются проверенными.
-- В каталоге они появятся после оформления подписки на платформу.
UPDATE "coach_profiles"
SET "moderation_status" = 'approved',
    "submitted_at" = COALESCE("submitted_at", NOW()),
    "moderated_at" = NOW()
WHERE "moderation_status" = 'draft';
