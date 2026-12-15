# Фундаментальное изменение: удаление планов питания

**Дата:** 2026-11-12  
**Тип:** удаление продуктовой функции (breaking для API)

## Суть

Из FitPlan полностью убрана возможность **составлять и хранить план питания** (ИИ/эвристический генератор калоража и приёмов пищи).  
Раздел Pro **«Питание»** оставлен только как **дневник** (`food_entries`: блюда, ккал, БЖУ за день).

## Почему

Функция планов питания усложняла схему (`meal_plans` + JSONB), API и тариф Pro, при этом не являлась ядром курсового продукта (тренировки, тренер, прогресс). Дневник питания остаётся достаточным для учёта еды.

## Что удалено

### База данных

- Таблица `meal_plans` (поля `title`, `daily_calories`, `content_json`, …).
- Создание таблицы убрано из `database/init/000_full_schema.sql`.
- При старте backend: `DROP TABLE IF EXISTS meal_plans` в `backend/src/server.js` (очистка уже развёрнутых БД).

### Backend

- `POST /api/nutrition/meal-plan`
- Генерация плана: `buildAiMealPlan`, `estimateDailyCalories`, `generateMealPlan`, `mapPlan`, чтение профиля для Mifflin–St Jeor
- Репозиторий: `getLatestMealPlan`, `createMealPlan`
- Ответ `GET /api/nutrition` больше не содержит `mealPlan`

### Frontend

- Блок «ИИ-план питания» в `NutritionHub`
- Клиентский метод `api.generateMealPlan`
- CSS: `.nutrition-hub__ai-toolbar`, `.nutrition-hub__plan`

### Продукт / тарифы

- Из описания тарифа **Pro** убраны пункты «План питания» и «Расчёт калоража»; остались чат и дневник питания (`paymentsService`, fallback в `App.jsx`).

### Документация

- Обновлены `docs/database/*`, `docs/api/README.md`, `docs/backend/README.md`.

## Что сохранено

- Вкладка/раздел «Питание» для CLIENT с feature-flag `nutrition` (Pro).
- CRUD дневника: `GET/POST/DELETE` food entries.
- Таблица `food_entries`.

## Миграция для существующих окружений

1. Задеплоить backend — при старте таблица `meal_plans` будет удалена.
2. Пересобрать frontend (чтобы пропал UI и вызов `/meal-plan`).
3. Клиенты, вызывавшие `POST /nutrition/meal-plan`, получат 404.

Данные старых планов после DROP не восстанавливаются (отдельный бэкап при необходимости делать до деплоя).

## Связанные файлы (основные)

- `backend/src/services/nutritionService.js`
- `backend/src/repositories/nutritionRepository.js`
- `backend/src/controllers/nutritionController.js`
- `backend/src/routes/nutritionRoutes.js`
- `backend/src/server.js`
- `backend/src/services/paymentsService.js`
- `frontend/src/components/NutritionHub.jsx`
- `frontend/src/api/client.js`
- `frontend/src/App.jsx`
- `frontend/src/theme-accmate.css`
- `database/init/000_full_schema.sql`
