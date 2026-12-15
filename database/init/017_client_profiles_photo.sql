-- Фото профиля клиента (карточка как у тренера).

ALTER TABLE IF EXISTS client_profiles
ADD COLUMN IF NOT EXISTS photo_url TEXT;
