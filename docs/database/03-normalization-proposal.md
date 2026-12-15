# Предложение нормализации и очистки схемы

Цель: довести схему до качественной 3НФ без потери текущего функционала FitPlan, убрать мёртвые таблицы/столбцы и устранить дублирование.

---

## 1. Что оставить без изменений (ядро)

| Таблица | Почему |
|---------|--------|
| `roles`, `user_roles` | RBAC, нормальная M:N |
| `users` (без Google Calendar токенов) | Учётки |
| `user_sessions` | Сессии express |
| `coach_clients` | 1 клиент → 1 тренер (PK на client_id) |
| `coach_profiles`, `client_profiles` | 1:1 профили |
| `exercises` (после чистки) | Библиотека |
| `client_programs` (без template_id) | Контейнер программы |
| `client_tasks` (после чистки) | To-do / тренировки |
| `client_task_comments` | История комментариев |
| `client_training_days` (только weekday) | Расписание |
| `progress_metrics` (без age_years) | Замеры |
| `payments` | Stripe |
| `coach_messages`, `coach_notes` | Коммуникации |
| `user_notifications` | Уведомления |
| `food_entries` | Дневник питания |

---

## 2. Таблицы к удалению

| Таблица | Причина | Риск |
|--------|---------|------|
| `progress_stats` | Нет INSERT/SELECT в коде; агрегаты считаются на лету | Низкий |
| `program_template_items` | Нет UI и репозитория | Низкий |
| `program_templates` | Не используется; `client_programs.template_id` всегда NULL | Низкий |
| `client_program_items` | Рабочий поток сразу в `client_tasks` | Низкий |
| `training_types` | Классификация через `muscle_group` + `load_type` | Низкий |

Порядок удаления FK: сначала дочерние (`program_template_items`, `client_program_items`), затем родители; с `exercises` снять `training_type_id`.

---

## 3. Столбцы к удалению / выносу

### 3.1. Удалить

| Таблица.столбец | Причина |
|----------------|---------|
| `exercises.training_type_id` | Справочник не используется |
| `exercises.difficulty_level` | Не участвует в CRUD/UI |
| `client_programs.template_id` | Нет шаблонов |
| `client_tasks.program_item_id` | Нет `client_program_items` |
| `client_tasks.exercise_name` | Денормализация; JOIN к `exercises.name` |
| `client_tasks.planned_day` | Заменено на `planned_weekday` |
| `client_training_days.training_day` | Заменено на `weekday_code` |
| `progress_metrics.age_years` | Вычисляется из `users.birth_date` |

### 3.2. Вынести (не удалять данные)

| Сейчас | Целевая таблица | Зачем |
|--------|-----------------|-------|
| `users.google_calendar_*` | `user_google_calendar_tokens` (1:1 по user_id) | Секреты отдельно от ПДн |
| `coach_profiles.age_years` | вычислять из `users.birth_date` | Убрать дубль |

### 3.3. Осознанно оставить денормализацию

| Поле | Решение |
|------|---------|
| `client_profiles.height_cm / weight_kg / body_fat_pct` | «Текущие» значения для карточки; история — в `progress_metrics`. При записи метрики обновлять профиль (уже так или добавить триггер/сервис). |
| `client_tasks.coach_comment` | Кэш последнего комментария; источник истины — `client_task_comments`. |
| `payments.product_name` | Снимок названия тарифа на момент оплаты (историчность). |

---

## 4. Целевая модель (3НФ)

```
roles ──< user_roles >── users ── 1:1 coach_profiles
                       │         └── 1:1 client_profiles
                       │         └── 1:1 user_google_calendar_tokens
                       ├──< coach_clients (PK client_id)
                       ├──< payments
                       ├──< user_notifications
                       ├──< food_entries
                       ├──< coach_messages
                       ├──< coach_notes
                       ├──< progress_metrics
                       ├──< client_training_days (UNIQUE client_id, weekday_code)
                       ├──< client_programs
                       └──< client_tasks >── exercises
                                 └──< client_task_comments
```

### Целевые ограничения

- `exercises.load_type IN ('weighted','bodyweight','cardio')`
- `client_tasks.planned_weekday BETWEEN 1 AND 7` NOT NULL (для активных задач)
- `client_training_days.weekday_code` NOT NULL + UNIQUE(client_id, weekday_code)
- `client_tasks.exercise_id` — предпочтительно NOT NULL для задач из библиотеки
- CHECK: вес/подходы для bodyweight/cardio могут быть NULL (логика в сервисе)

---

## 5. Качественное оформление (соглашения)

1. **Имена:** `snake_case`, таблицы во множественном числе, FK = `<entity>_id`.
2. **Время:** везде `TIMESTAMPTZ`; даты расписания — `DATE` или `SMALLINT` weekday.
3. **Статусы:** CHECK + документированный enum в коде (`payments.status`, `client_programs.status`).
4. **Мягкое удаление:** не вводить без нужды; сейчас достаточно `users.is_active` и archive программ.
5. **Индексы:** только под реальные запросы (см. [02-relationships.md](02-relationships.md)).
6. **Миграции:** один идемпотентный `000_full_schema.sql` для чистой установки + отдельный скрипт cleanup для существующих БД (см. [04-migration-plan.md](04-migration-plan.md)).

---

## 6. Влияние на код

| Изменение | Backend | Frontend |
|-----------|---------|----------|
| DROP `exercise_name` | SELECT через JOIN `exercises.name` (уже есть `exercise_load_type`) | Убрать fallback на `exercise_name` |
| DROP `planned_day` / `training_day` | Только weekday API | Без изменений UX |
| DROP templates / program_items / progress_stats / training_types | Удалить мёртвые упоминания FK | Нет |
| Вынос Google tokens | `googleCalendarRepository` → новая таблица | Нет |
| DROP `age_years` в metrics | Считать возраст в сервисе | Отображать вычисленный возраст |

Миграцию SQL **не применять автоматически** без явного запроса; этот документ — план.
