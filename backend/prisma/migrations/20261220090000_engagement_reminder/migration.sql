-- Отметка о напоминании: оплаченный период сотрудничества скоро закончится.
ALTER TABLE "coach_engagements" ADD COLUMN "reminder_sent_at" TIMESTAMPTZ(6);
