-- AlterTable
ALTER TABLE "coach_platform_subscriptions" ADD COLUMN     "reminder_sent_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE UNIQUE INDEX "uq_payments_provider_payment_id" ON "payments"("provider", "provider_payment_id");
