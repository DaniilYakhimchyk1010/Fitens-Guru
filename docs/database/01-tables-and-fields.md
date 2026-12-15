# Описание таблиц и полей

Статус столбца:

- **активен** — читается/пишется в коде  
- **legacy** — ещё есть в схеме/запросах, но продуктово устарел  
- **не используется** — в коде приложения нет обращений  

---

## 1. roles

Справочник ролей RBAC.

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| id | BIGSERIAL | PK | активен | Суррогатный ключ |
| code | VARCHAR(32) | UNIQUE NOT NULL | активен | `ADMIN`, `COACH`, `CLIENT` |
| name | VARCHAR(64) | NOT NULL | активен | Человекочитаемое имя |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | активен | Дата создания |

---

## 2. users

Учётная запись.

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| id | BIGSERIAL | PK | активен | ID пользователя |
| email | VARCHAR(255) | UNIQUE NOT NULL | активен | Логин |
| password_hash | TEXT | NOT NULL | активен | Хэш пароля (bcrypt); для TG/Google может быть заглушка |
| first_name | VARCHAR(100) | NOT NULL | активен | Имя |
| last_name | VARCHAR(100) | NOT NULL | активен | Фамилия |
| birth_date | DATE | | активен | Дата рождения |
| gender | VARCHAR(16) | | активен | Пол |
| phone | VARCHAR(30) | | активен | Телефон |
| google_sub | VARCHAR(255) | UNIQUE | активен | Subject Google OAuth |
| telegram_id | BIGINT | UNIQUE | активен | Telegram user id |
| google_calendar_refresh_token | TEXT | | активен* | Refresh token Calendar (*рекомендуется вынести) |
| google_calendar_access_token | TEXT | | активен* | Access token |
| google_calendar_token_expiry | TIMESTAMPTZ | | активен* | Срок access token |
| google_calendar_id | VARCHAR(255) | | активен* | ID календаря |
| is_active | BOOLEAN | DEFAULT TRUE | активен | Признак активности |
| created_at / updated_at | TIMESTAMPTZ | | активен | Аудит |

\* Используется модулем Google Calendar, но нарушает принцип «одна таблица — одна ответственность».

---

## 3. user_roles

Связь пользователь ↔ роль (M:N).

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| user_id | BIGINT | PK, FK → users | активен | Пользователь |
| role_id | BIGINT | PK, FK → roles | активен | Роль |
| assigned_at | TIMESTAMPTZ | DEFAULT NOW() | активен | Когда назначена |

На практике в UI чаще одна роль на пользователя (при смене роли старые удаляются).

---

## 4. user_sessions

Сессии `express-session` + `connect-pg-simple` (создаётся runtime).

Типовые поля библиотеки: `sid`, `sess` (JSONB), `expire`.  
Хранит серверную сессию cookie; не часть предметной модели, но обязательна для auth.

---

## 5. coach_clients

Назначение клиента тренеру.

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| coach_id | BIGINT | FK → users | активен | Тренер |
| client_id | BIGINT | **PK**, FK → users | активен | Клиент (один тренер) |
| assigned_at | TIMESTAMPTZ | | активен | Дата назначения |

CHECK: `coach_id <> client_id`.

---

## 6. coach_profiles

Карточка тренера (1:1 к users).

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| user_id | BIGINT | PK, FK → users | активен | Тренер |
| photo_url | TEXT | | активен | URL фото |
| achievements | TEXT | DEFAULT '' | активен | Достижения |
| age_years | SMALLINT | 16–100 | активен | Возраст (дублирует смысл birth_date) |
| updated_at | TIMESTAMPTZ | | активен | Обновление |

---

## 7. client_profiles

Карточка клиента (1:1).

| Поле | Тип | Ограничения | Статус | Описание |
|------|-----|-------------|--------|----------|
| user_id | BIGINT | PK, FK → users | активен | Клиент |
| training_goal | TEXT | | активен | Цель |
| health_constraints | TEXT | | активен | Ограничения по здоровью |
| height_cm | NUMERIC(5,2) | | активен | Текущий рост (дубль с метриками) |
| weight_kg | NUMERIC(5,2) | | активен | Текущий вес |
| body_fat_pct | NUMERIC(5,2) | | активен | % жира |
| notes | TEXT | | активен | Заметки |
| photo_url | TEXT | | активен | Фото |
| updated_at | TIMESTAMPTZ | | активен | Обновление |

---

## 8. training_types

Справочник типов тренировок.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | **не используется** в CRUD | |
| code | VARCHAR UNIQUE | не используется | |
| name | VARCHAR | не используется | |
| description | TEXT | не используется | |
| created_by | FK users | не используется | |
| created_at | TIMESTAMPTZ | не используется | |

Фактически классификация упражнений идёт через `exercises.muscle_group` и `load_type`.

---

## 9. exercises

Библиотека упражнений.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| training_type_id | FK training_types | **не используется** | Устаревшая связь |
| muscle_group | VARCHAR(64) | активен | Группа мышц / cardio |
| load_type | VARCHAR(32) | активен | `weighted` / `bodyweight` / `cardio` |
| name | VARCHAR(150) | активен | Название |
| description | TEXT | активен | Краткое описание |
| instruction_text | TEXT | активен | Инструкция (HTML/текст) |
| media_image_url | TEXT | активен | Картинка |
| media_video_url | TEXT | активен | Видео |
| difficulty_level | SMALLINT 1–5 | **не используется** | |
| created_at | TIMESTAMPTZ | активен | |

---

## 10. program_templates / program_template_items

Шаблоны программ и их упражнения.

**Статус: не используются** прикладным кодом (нет репозитория template items, UI шаблонов нет).  
`client_programs.template_id` может быть NULL и фактически всегда NULL в рабочем сценарии.

---

## 11. client_programs

Персональная программа клиента (контейнер для задач).

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| client_id | FK users | активен | Клиент |
| coach_id | FK users | активен | Тренер (опц.) |
| template_id | FK templates | legacy | Почти не заполняется |
| name | VARCHAR | активен | Название |
| status | VARCHAR | активен | draft/active/archived |
| starts_on / ends_on | DATE | активен | Период |
| created_at / updated_at | TIMESTAMPTZ | активен | |

Используется как «программа по умолчанию» при создании `client_tasks`.

---

## 12. client_program_items

Элементы персональной программы на дату.

**Статус: не используется** (репозитория нет). Рабочий поток идёт сразу в `client_tasks`.

---

## 13. client_tasks

Центральная таблица тренировочных to-do (повторяющиеся по дню недели).

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| client_id | FK users | активен | Клиент |
| program_id | FK client_programs | активен | Привязка к программе |
| program_item_id | FK client_program_items | **не используется** | |
| exercise_id | FK exercises | активен | Упражнение из библиотеки |
| exercise_name | VARCHAR(150) | legacy/денорм. | Копия названия |
| planned_day | DATE | legacy | Разовая дата |
| planned_weekday | SMALLINT 1–7 | активен | День недели ISO |
| title | VARCHAR(200) | активен | Заголовок задачи |
| description | TEXT | активен | Описание |
| planned_weight_kg / sets / reps | NUMERIC/SMALLINT | активен | План |
| actual_weight_kg / sets / reps | NUMERIC/SMALLINT | активен | Факт |
| is_completed | BOOLEAN | активен | Выполнено (сессия) |
| completed_at | TIMESTAMPTZ | активен | Когда отмечено |
| coach_comment | TEXT | активен* | Последний комментарий (*есть история в comments) |
| valid_from / valid_until | DATE | активен | Окно повторения |
| created_at | TIMESTAMPTZ | активен | |

---

## 14. client_task_comments

История комментариев тренера к задаче.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| task_id | FK client_tasks CASCADE | активен | Задача |
| coach_id | FK users | активен | Автор |
| comment_text | TEXT | активен | Текст |
| created_at | TIMESTAMPTZ | активен | |

---

## 15. client_training_days

Дни недели, в которые клиент тренируется.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| client_id | FK users | активен | |
| training_day | DATE | legacy | Старая модель «конкретная дата» |
| weekday_code | SMALLINT 1–7 NOT NULL | активен | День недели |
| created_at | TIMESTAMPTZ | активен | |

Уникальность в runtime: `(client_id, weekday_code)`.

---

## 16. progress_metrics

История замеров тела.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| client_id | FK users | активен | |
| metric_date | DATE | активен | Дата замера |
| age_years | SMALLINT | legacy | Выводимо из birth_date |
| height_cm, weight_kg, body_fat_pct | NUMERIC | активен | |
| chest_cm, waist_cm, hips_cm | NUMERIC | активен | Обхваты |
| note | TEXT | активен | |
| created_at | TIMESTAMPTZ | активен | |

---

## 17. progress_stats

Агрегированная статистика за период.

**Статус: не используется** (нет INSERT/SELECT в репозиториях).  
Поля: `period_start/end`, `completed_tasks`, `completion_rate_pct`, `workouts_done`.

---

## 18. payments

Платежи Stripe за подписку.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| user_id | FK users | активен | Плательщик |
| amount_cents | INTEGER > 0 | активен | Сумма в центах |
| currency | VARCHAR(3) | активен | Обычно usd |
| product_code | VARCHAR(64) | активен | plan_base / plan_medium / plan_pro / legacy |
| product_name | VARCHAR(200) | активен | Отображаемое имя |
| status | VARCHAR(32) | активен | pending/paid/failed/canceled/expired |
| stripe_checkout_session_id | VARCHAR UNIQUE | активен | |
| stripe_payment_intent_id | VARCHAR | активен | |
| created_at / updated_at | TIMESTAMPTZ | активен | |

Тариф пользователя выводится из **последнего paid** платежа (не отдельная таблица подписок).

---

## 19. coach_messages

Сообщения чата тренер ↔ клиент.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| coach_id | FK users | активен | Пара чата |
| client_id | FK users | активен | Пара чата |
| sender_id | FK users | активен | Кто отправил |
| body | TEXT | активен | Текст |
| created_at | TIMESTAMPTZ | активен | |
| read_at | TIMESTAMPTZ | активен | Когда прочитал собеседник, NULL — не прочитано |
| media_kind | VARCHAR(5) | активен | photo, video или NULL |
| media_file | VARCHAR(80) | активен | Имя файла в `uploads/chat` |
| media_width / media_height | INTEGER | активен | Размер кадра |

---

## 20. coach_notes

Личные заметки тренера (не привязаны к клиенту в схеме).

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| coach_id | FK users | активен | Владелец |
| title | VARCHAR | активен | |
| body | TEXT | активен | |
| created_at / updated_at | TIMESTAMPTZ | активен | |

---

## 21. user_notifications

Уведомления в колокольчике.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| user_id | FK users | активен | Получатель |
| body | TEXT | активен | Текст |
| created_at | TIMESTAMPTZ | активен | |
| read_at | TIMESTAMPTZ | активен | NULL = непрочитано |

---

## 22. food_entries

Дневник питания.

| Поле | Тип | Статус | Описание |
|------|-----|--------|----------|
| id | BIGSERIAL PK | активен | |
| user_id | FK users | активен | |
| entry_date | DATE | активен | День |
| meal_type | VARCHAR | активен | breakfast, lunch, snack, dinner; у старых записей — meal |
| food_id | FK foods, SET NULL | активен | Продукт |
| grams | INTEGER | активен | Вес порции |
| plan_item_id | FK nutrition_plan_items, SET NULL | активен | Позиция меню, отмеченная как съеденная; уникальна на пользователя и день |
| name | VARCHAR | активен | Блюдо |
| calories | INTEGER ≥ 0 | активен | |
| protein_g / fat_g / carbs_g | NUMERIC | активен | БЖУ |
| created_at | TIMESTAMPTZ | активен | |

---

## 23. meal_plans — удалена

Таблица `meal_plans` и ИИ-генерация планов питания **удалены** из продукта (2026-11-12).  
С 2026-12-15 меню составляет тренер вручную, таблицы ниже. См. `docs/changelog/2026-11-12-remove-meal-plans.md`.

---

## foods

Продукты, значения на 100 г: `name`, `calories`, `protein_g`, `fat_g`, `carbs_g`. `owner_id` NULL — общий справочник, иначе продукт видит только владелец.

## nutrition_plans

План питания, один на пару `client_id` + `coach_id`: нормы `calories`, `protein_g`, `fat_g`, `carbs_g` и `comment`.

## nutrition_plan_items

Позиции меню: `plan_id` (CASCADE), `weekday` 1–7, `meal`, `position`, `food_id` (SET NULL), `name`, `grams`, калории и БЖУ порции снимком.
