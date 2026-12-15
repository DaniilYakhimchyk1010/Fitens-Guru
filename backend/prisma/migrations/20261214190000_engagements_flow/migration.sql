-- Сотрудничество клиент–тренер через каталог: заявка → (оплата) → активно → завершено,
-- отзывы только по реальному сотрудничеству.
-- Миграция ручная: структура таблиц уже есть (20261214160457_coach_aggregator),
-- здесь — правки ограничений и перенос текущих пар coach_clients.

-- Сотрудничество, назначенное администратором, и бесплатный тариф тренера имеют цену 0.
ALTER TABLE "coach_engagements" DROP CONSTRAINT IF EXISTS "coach_engagements_price_check";
ALTER TABLE "coach_engagements" ADD CONSTRAINT "coach_engagements_price_check"
  CHECK ("price_cents_snapshot" >= 0);

-- Ответ тренера на отзыв (виден в каталоге под отзывом).
ALTER TABLE "coach_reviews" ADD COLUMN IF NOT EXISTS "coach_reply" TEXT;
ALTER TABLE "coach_reviews" ADD COLUMN IF NOT EXISTS "coach_replied_at" TIMESTAMPTZ(6);

-- Текущие пары тренер–клиент (их раньше создавал администратор) становятся активным
-- сотрудничеством. Без этого клиент не сможет оставить отзыв своему тренеру,
-- а история работы потеряется при смене тренера.
INSERT INTO "coach_engagements" (
  "client_id", "coach_id", "offer_id", "status",
  "offer_title_snapshot", "price_cents_snapshot", "currency_snapshot", "billing_period_snapshot",
  "includes_training_snapshot", "includes_nutrition_snapshot", "includes_chat_snapshot",
  "requested_at", "accepted_at", "started_at"
)
SELECT cc."client_id", cc."coach_id", NULL, 'active',
       'Сопровождение (назначено администратором)', 0, 'byn', 'month',
       TRUE, FALSE, TRUE,
       cc."assigned_at", cc."assigned_at", cc."assigned_at"
FROM "coach_clients" cc
JOIN "coach_profiles" cp ON cp."user_id" = cc."coach_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "coach_engagements" e
  WHERE e."client_id" = cc."client_id"
    AND e."status" IN ('active', 'paused', 'disputed')
);
