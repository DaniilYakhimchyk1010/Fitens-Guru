-- Удаление таблиц и столбцов, к которым приложение не обращается.
-- IF EXISTS: старые базы и базы из database/init могут отличаться составом объектов.

-- Столбцы (вместе с ними удаляются их CHECK, внешние ключи и индексы)
ALTER TABLE "client_profiles"
  DROP COLUMN IF EXISTS "fitness_level",
  DROP COLUMN IF EXISTS "preferred_format",
  DROP COLUMN IF EXISTS "budget_max_cents",
  DROP COLUMN IF EXISTS "city",
  DROP COLUMN IF EXISTS "preferred_coach_gender",
  DROP COLUMN IF EXISTS "onboarding_completed_at";

ALTER TABLE "payments"
  DROP COLUMN IF EXISTS "stripe_checkout_session_id",
  DROP COLUMN IF EXISTS "stripe_payment_intent_id",
  DROP COLUMN IF EXISTS "platform_fee_cents",
  DROP COLUMN IF EXISTS "refunded_at",
  DROP COLUMN IF EXISTS "refund_reason";

ALTER TABLE "exercises"
  DROP COLUMN IF EXISTS "training_type_id",
  DROP COLUMN IF EXISTS "difficulty_level";

ALTER TABLE "coach_platform_subscriptions"
  DROP COLUMN IF EXISTS "cancel_at_period_end",
  DROP COLUMN IF EXISTS "canceled_at";

ALTER TABLE "client_tasks" DROP COLUMN IF EXISTS "program_item_id";
ALTER TABLE "client_programs" DROP COLUMN IF EXISTS "template_id";
ALTER TABLE "platform_plans" DROP COLUMN IF EXISTS "description";

-- Таблицы: сначала зависимые
DROP TABLE IF EXISTS "support_ticket_messages";
DROP TABLE IF EXISTS "support_tickets";
DROP TABLE IF EXISTS "client_program_items";
DROP TABLE IF EXISTS "program_template_items";
DROP TABLE IF EXISTS "program_templates";
DROP TABLE IF EXISTS "training_types";
DROP TABLE IF EXISTS "progress_stats";
DROP TABLE IF EXISTS "client_goals";

-- Перечисления, которые больше нигде не используются
DROP TYPE IF EXISTS "support_ticket_category";
DROP TYPE IF EXISTS "support_ticket_status";
DROP TYPE IF EXISTS "fitness_level";
