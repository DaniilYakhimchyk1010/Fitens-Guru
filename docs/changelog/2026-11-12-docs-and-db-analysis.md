# Журнал: анализ БД и создание документации

**Дата:** 2026-11-12  
**Контекст:** анализ схемы FitPlan по SQL (`database/init`) и фактическому использованию в `backend/src` / `frontend/src`. Live PostgreSQL на момент анализа был недоступен (Docker Desktop выключен); выводы сверены с кодом репозиториев.

## Выполненные действия

1. Создана директория `docs/` с подпапками `database`, `backend`, `frontend`, `api`, `changelog`.
2. Проанализированы таблицы и столбцы: активные vs «мёртвые» (нет чтения/записи в коде).
3. Составлено описание таблиц и полей: `database/01-tables-and-fields.md`.
4. Задокументированы связи: `database/02-relationships.md`.
5. Предложение нормализации и удаления лишнего: `database/03-normalization-proposal.md`.
6. План cleanup-миграции (без автозапуска): `database/04-migration-plan.md`.
7. Обзоры: `backend/README.md`, `frontend/README.md`, `api/README.md`, `database/README.md`, корневой `docs/README.md`.

## Источники анализа

- `database/init/000_full_schema.sql` и миграции `001`–`019`
- Runtime-миграции в `backend/src/server.js`
- SQL в `backend/src/repositories/*`
- Клиент API `frontend/src/api/client.js`

## Ключевые выводы (кратко)

- Рабочий контур: пользователи/роли, упражнения, дни тренировок, `client_tasks`, метрики, чат, платежи, дневник питания, уведомления, профили.
- Слабо/не используются: `progress_stats`, `program_templates`, `program_template_items`, `client_program_items`, `training_types` (+ `exercises.training_type_id`, `difficulty_level`).
- Денормализация/техдолг: `client_tasks.exercise_name`, `planned_day`, дубли веса/роста в профиле и метриках, OAuth-токены Google Calendar в `users`.

## Позднейшее фундаментальное изменение (тот же день)

Удалены планы питания (`meal_plans`, ИИ-генерация, `POST /nutrition/meal-plan`). Подробности: [2026-11-12-remove-meal-plans.md](2026-11-12-remove-meal-plans.md).

Добавлена ER-схема связей по полям: [../database/05-er-diagram.md](../database/05-er-diagram.md).
