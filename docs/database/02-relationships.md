# Связи между таблицами

Визуальная ER-схема с полями FK: [05-er-diagram.md](05-er-diagram.md).

## Обозначения

- **1 : 1** — ровно одна связанная запись (или 0..1)
- **1 : N** — один ко многим
- **M : N** — многие ко многим (через связующую таблицу)
- **ON DELETE CASCADE** — дочерние строки удаляются вместе с родителем
- **ON DELETE SET NULL** — ссылка обнуляется

---

## Карта связей (активный контур)

```
roles 1 ──< user_roles >── 1 users
users 1 ── 0..1 coach_profiles
users 1 ── 0..1 client_profiles
users 1 ──< coach_clients (как coach)
users 1 ── 0..1 coach_clients (как client, PK)
users 1 ──< payments
users 1 ──< user_notifications
users 1 ──< client_training_days
users 1 ──< client_programs
users 1 ──< client_tasks
users 1 ──< progress_metrics
users 1 ──< coach_messages (coach / client / sender)
users 1 ──< coach_notes
users 1 ──< food_entries

exercises 1 ──< client_tasks
client_programs 1 ──< client_tasks
client_tasks 1 ──< client_task_comments
```

---

## Детализация

| Родитель | Потомок | Тип | FK / ключ | ON DELETE | Комментарий |
|----------|---------|-----|-----------|-----------|-------------|
| roles | user_roles | 1:N | role_id | CASCADE | Справочник ролей |
| users | user_roles | 1:N | user_id | CASCADE | |
| users | coach_profiles | 1:0..1 | user_id = PK | CASCADE | Профиль тренера |
| users | client_profiles | 1:0..1 | user_id = PK | CASCADE | Профиль клиента |
| users | coach_clients | 1:N | coach_id | CASCADE | Тренер ведёт клиентов |
| users | coach_clients | 1:0..1 | client_id = PK | CASCADE | У клиента один тренер |
| users | payments | 1:N | user_id | CASCADE | История оплат |
| users | user_notifications | 1:N | user_id | CASCADE | |
| users | client_training_days | 1:N | client_id | CASCADE | Расписание дней |
| users | client_programs | 1:N | client_id | CASCADE | Программы |
| users | client_programs | 1:N | coach_id | SET NULL | Автор-тренер |
| users | client_tasks | 1:N | client_id | CASCADE | To-do |
| exercises | client_tasks | 1:N | exercise_id | SET NULL | Можно отвязать упражнение |
| client_programs | client_tasks | 1:N | program_id | SET NULL | |
| client_tasks | client_task_comments | 1:N | task_id | CASCADE | История комментариев |
| users | client_task_comments | 1:N | coach_id | SET NULL | |
| users | progress_metrics | 1:N | client_id | CASCADE | Замеры |
| users | coach_messages | 1:N | coach_id, client_id, sender_id | CASCADE | Чат |
| users | coach_notes | 1:N | coach_id | CASCADE | Заметки |
| users | food_entries | 1:N | user_id | CASCADE | Дневник питания |
| users | nutrition_plans | 1:N | client_id, coach_id | CASCADE | План питания |
| nutrition_plans | nutrition_plan_items | 1:N | plan_id | CASCADE | Меню |
| users | foods | 1:N | owner_id | CASCADE | Свои продукты |
| training_types | exercises | 1:N | training_type_id | SET NULL | **не используется** |
| program_templates | program_template_items | 1:N | template_id | CASCADE | **не используется** |
| exercises | program_template_items | 1:N | exercise_id | RESTRICT | **не используется** |
| program_templates | client_programs | 1:N | template_id | SET NULL | **почти не используется** |
| client_programs | client_program_items | 1:N | program_id | CASCADE | **не используется** |
| users | progress_stats | 1:N | client_id | CASCADE | **не используется** |

---

## Логические (не FK) зависимости

| От | К | Смысл |
|----|---|-------|
| `client_tasks.exercise_name` | `exercises.name` | Денормализованная копия названия |
| `payments.product_code` | тарифы в коде (`subscriptionTier.js`) | Нет таблицы продуктов |
| `progress_metrics.age_years` | `users.birth_date` | Возраст вычисляем |
| `client_profiles.height/weight` | последний `progress_metrics` | Дублирование «текущего» состояния |

---

## Рекомендуемые индексы (уже есть / желательны)

Уже типично создаются:

- `client_tasks(client_id)`, `(client_id, program_id)`
- `client_task_comments(task_id, created_at DESC)`
- `coach_messages(coach_id, client_id, created_at)`
- `payments(user_id)`, `(status)`
- `user_notifications(user_id, created_at DESC)`, partial unread

Желательно добавить после чистки:

- `client_tasks(client_id, planned_weekday)`
- `client_training_days(client_id, weekday_code)` UNIQUE (уже enforced constraint)
- `exercises(muscle_group, load_type)`
