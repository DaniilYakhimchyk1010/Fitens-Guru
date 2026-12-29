-- Ключ шифрования Web Push получил понятное имя. RENAME сохраняет данные: включённые уведомления продолжают работать.
ALTER TABLE "push_subscriptions" RENAME COLUMN "p256dh" TO "wp_key";
COMMENT ON COLUMN "push_subscriptions"."wp_key" IS 'Открытый ключ браузера для Web Push (в стандарте p256dh)';
