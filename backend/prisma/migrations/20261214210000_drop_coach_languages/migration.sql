-- Языки тренера убраны из продукта: из карточки, каталога и фильтров.
ALTER TABLE "coach_profiles" DROP COLUMN IF EXISTS "languages";
