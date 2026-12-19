-- Вход через Telegram убран из продукта. Индекс и ограничение уникальности удаляются вместе с колонкой.
ALTER TABLE "users" DROP COLUMN IF EXISTS "telegram_id";
