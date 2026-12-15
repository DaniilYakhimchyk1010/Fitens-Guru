# Обзор базы данных FitPlan

## Назначение

Хранение учётных записей и ролей, библиотеки упражнений, персональных тренировочных задач (to-do по дням недели), прогресса, связи тренер–клиент, чата, платежей подписки, питания и уведомлений.

СУБД: **PostgreSQL 16**, схема `public`. Идентификаторы сущностей — `BIGSERIAL` / `BIGINT`.

## Доменные контуры

```
[Аутентификация] users, roles, user_roles, user_sessions
[Профили]        coach_profiles, client_profiles
[Связь]          coach_clients
[Контент]        exercises (+ training_types — почти не используется)
[Планы]          client_programs → client_tasks → client_task_comments
[Расписание]     client_training_days
[Прогресс]       progress_metrics (+ progress_stats — не используется)
[Коммуникации]   coach_messages, coach_notes, user_notifications
[Оплата]         payments
[Питание]        foods, nutrition_plans, nutrition_plan_items, food_entries (дневник)
[Шаблоны]        program_templates, program_template_items, client_program_items — почти не используются
```

## Текущее качество схемы (оценка)

| Критерий | Оценка | Комментарий |
|----------|--------|-------------|
| 1НФ | в целом да | Атомарные поля |
| 2НФ | да | Нет составных ключей с частичной зависимостью (кроме естественных PK) |
| 3НФ | частично | `exercise_name` зависит от `exercise_id`; `age_years` выводим из `birth_date` |
| Целостность | средне | Есть FK и CHECK, но часть устаревших столбцов и «пустых» таблиц |
| Единообразие | слабо | Наслоение миграций: `planned_day` vs `planned_weekday`, `training_day` vs `weekday_code` |

## Главные проблемы

1. **Мёртвый слой шаблонов программ** — таблицы есть, UI/репозитории template items не используют.
2. **Два способа планирования** — разовая дата (`planned_day`) и повторяющийся weekday; в продукте доминирует weekday.
3. **Денормализация имени упражнения** в задаче.
4. **Секреты OAuth** лежат в `users` рядом с ПДн.
5. **`progress_stats`** не заполняется кодом — агрегаты лучше считать запросом или materialized view позже.
6. **`training_types` / `difficulty_level`** не участвуют в текущем CRUD упражнений (используются `muscle_group` + `load_type`).

Подробности и целевая модель: [03-normalization-proposal.md](03-normalization-proposal.md).
