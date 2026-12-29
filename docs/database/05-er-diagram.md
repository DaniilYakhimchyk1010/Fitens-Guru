# ER-схема FitPlan (связи по полям)

Актуальный **рабочий** контур: таблицы и столбцы, связанные внешними ключами.  
Типы связей: **1:1**, **1:N**, **M:N** (через связующую таблицу).

Диаграмма составлена до перехода на миграции Prisma. Действующая схема: `backend/prisma/schema.prisma`.  
Таблица `meal_plans` удалена. Legacy-таблицы (`training_types`, templates, `progress_stats`, …) на основной схеме не показаны — см. [02-relationships.md](02-relationships.md).

---

## Обозначения на диаграмме

| Символ Mermaid | Тип связи |
|----------------|-----------|
| `\|\|--\|\|` | 1 : 1 |
| `\|\|--o\|` | 1 : 0..1 |
| `\|\|--o{` | 1 : N |
| `}o--o{` | M : N (через промежуточную таблицу) |

Подпись на ребре — **имя FK-столбца** (или состав ключа).

---

## Диаграмма связей (ER)

```mermaid
erDiagram
    roles {
        bigint id PK
        varchar code UK
        varchar name
    }

    users {
        bigint id PK
        varchar email UK
        text password_hash
        varchar first_name
        varchar last_name
        date birth_date
        varchar gender
        varchar google_sub UK
        boolean is_active
    }

    user_roles {
        bigint user_id PK_FK
        bigint role_id PK_FK
        timestamptz assigned_at
    }

    google_calendar_connections {
        bigint user_id PK_FK
        text refresh_token_encrypted
        varchar calendar_id
    }

    coach_profiles {
        bigint user_id PK_FK
        text photo_url
        text achievements
        smallint age
    }

    client_profiles {
        bigint user_id PK_FK
        text training_goal
        numeric height
        numeric weight
        text photo_url
    }

    coach_clients {
        bigint client_id PK_FK
        bigint coach_id FK
        timestamptz assigned_at
    }

    exercises {
        bigint id PK
        varchar muscle_group
        varchar load_type
        varchar name
        text instruction_text
    }

    client_programs {
        bigint id PK
        bigint client_id FK
        bigint coach_id FK
        varchar name
        varchar status
        date starts_on
        date ends_on
    }

    client_tasks {
        bigint id PK
        bigint client_id FK
        bigint program_id FK
        bigint exercise_id FK
        smallint planned_weekday
        varchar title
        boolean is_completed
    }

    client_task_comments {
        bigint id PK
        bigint task_id FK
        bigint coach_id FK
        text comment_text
    }

    client_training_days {
        bigint id PK
        bigint client_id FK
        smallint weekday_code
    }

    progress_metrics {
        bigint id PK
        bigint client_id FK
        date metric_date
        numeric height
        numeric weight
    }

    payments {
        bigint id PK
        bigint user_id FK
        integer amount
        varchar product_code
        varchar status
    }

    coach_messages {
        bigint id PK
        bigint coach_id FK
        bigint client_id FK
        bigint sender_id FK
        text body
    }

    coach_notes {
        bigint id PK
        bigint coach_id FK
        varchar title
        text body
    }

    user_notifications {
        bigint id PK
        bigint user_id FK
        text body
        timestamptz read_at
    }

    food_entries {
        bigint id PK
        bigint user_id FK
        date entry_date
        varchar name
        integer calories
    }

    %% --- Auth / RBAC ---
    users ||--o{ user_roles : "user_id"
    roles ||--o{ user_roles : "role_id"

    %% --- Profiles 1:0..1 ---
    users ||--o| google_calendar_connections : "user_id = PK"
    users ||--o| coach_profiles : "user_id = PK"
    users ||--o| client_profiles : "user_id = PK"

    %% --- Coach–client ---
    users ||--o{ coach_clients : "coach_id"
    users ||--o| coach_clients : "client_id = PK"

    %% --- Training ---
    users ||--o{ client_programs : "client_id"
    users ||--o{ client_programs : "coach_id"
    users ||--o{ client_tasks : "client_id"
    users ||--o{ client_training_days : "client_id"
    client_programs ||--o{ client_tasks : "program_id"
    exercises ||--o{ client_tasks : "exercise_id"
    client_tasks ||--o{ client_task_comments : "task_id"
    users ||--o{ client_task_comments : "coach_id"

    %% --- Progress / payments / nutrition ---
    users ||--o{ progress_metrics : "client_id"
    users ||--o{ payments : "user_id"
    users ||--o{ food_entries : "user_id"
    users ||--o{ user_notifications : "user_id"

    %% --- Communications ---
    users ||--o{ coach_messages : "coach_id"
    users ||--o{ coach_messages : "client_id"
    users ||--o{ coach_messages : "sender_id"
    users ||--o{ coach_notes : "coach_id"
```

---

## Таблица связей по полям

| Тип | Родитель.поле | → | Потомок.поле | ON DELETE | Смысл |
|-----|---------------|---|--------------|-----------|--------|
| **M:N** | `users.id` | ↔ | `user_roles.user_id` | CASCADE | Пользователь ↔ роли |
| **M:N** | `roles.id` | ↔ | `user_roles.role_id` | CASCADE | Роль ↔ пользователи |
| **1:0..1** | `users.id` | → | `coach_profiles.user_id` (PK) | CASCADE | Профиль тренера |
| **1:0..1** | `users.id` | → | `client_profiles.user_id` (PK) | CASCADE | Профиль клиента |
| **1:N** | `users.id` | → | `coach_clients.coach_id` | CASCADE | Тренер → клиенты |
| **1:0..1** | `users.id` | → | `coach_clients.client_id` (PK) | CASCADE | Клиент → один тренер |
| **1:N** | `users.id` | → | `client_programs.client_id` | CASCADE | Программы клиента |
| **1:N** | `users.id` | → | `client_programs.coach_id` | SET NULL | Автор-тренер программы |
| **1:N** | `users.id` | → | `client_tasks.client_id` | CASCADE | Задачи клиента |
| **1:N** | `client_programs.id` | → | `client_tasks.program_id` | SET NULL | Задача в программе |
| **1:N** | `exercises.id` | → | `client_tasks.exercise_id` | SET NULL | Упражнение из библиотеки |
| **1:N** | `client_tasks.id` | → | `client_task_comments.task_id` | CASCADE | Комментарии к задаче |
| **1:N** | `users.id` | → | `client_task_comments.coach_id` | SET NULL | Автор комментария |
| **1:N** | `users.id` | → | `client_training_days.client_id` | CASCADE | Дни недели тренировок |
| **1:N** | `users.id` | → | `progress_metrics.client_id` | CASCADE | Замеры тела |
| **1:N** | `users.id` | → | `payments.user_id` | CASCADE | Платежи |
| **1:N** | `users.id` | → | `food_entries.user_id` | CASCADE | Дневник питания |
| **1:N** | `users.id` | → | `user_notifications.user_id` | CASCADE | Уведомления |
| **1:N** | `users.id` | → | `coach_messages.coach_id` | CASCADE | Пара чата (тренер) |
| **1:N** | `users.id` | → | `coach_messages.client_id` | CASCADE | Пара чата (клиент) |
| **1:N** | `users.id` | → | `coach_messages.sender_id` | CASCADE | Кто отправил |
| **1:N** | `users.id` | → | `coach_notes.coach_id` | CASCADE | Заметки тренера |

---

## Краткая текстовая карта

```
roles ──< user_roles >── users
users ──1:0..1── coach_profiles
users ──1:0..1── client_profiles
users ──1:N── coach_clients.coach_id
users ──1:0..1── coach_clients.client_id (PK)
users ──1:N── client_programs / client_tasks / client_training_days
users ──1:N── progress_metrics / payments / food_entries / user_notifications
users ──1:N── coach_messages (×3: coach_id, client_id, sender_id)
users ──1:N── coach_notes / client_task_comments.coach_id
exercises ──1:N── client_tasks.exercise_id
client_programs ──1:N── client_tasks.program_id
client_tasks ──1:N── client_task_comments.task_id
```

Служебная таблица сессий `user_sessions` (connect-pg-simple) к предметной модели FK не привязана.
