# Backend (Express)

## Назначение

REST API FitPlan: аутентификация (сессия / Google / Telegram), RBAC, упражнения, to-do тренировок, метрики, чат, платежи Stripe, питание, Google Calendar для тренера.

## Структура каталогов

```
backend/src/
  app.js              # Express app, mount routes, session, static uploads
  server.js           # listen + runtime SQL migrations (load_type и др.)
  config/env.js       # переменные окружения
  routes/             # HTTP-маршруты → controllers
  controllers/        # разбор req/res
  services/           # бизнес-правила
  repositories/       # SQL через pg
  middlewares/        # auth, upload, roles
  utils/              # mediaUrl, sanitize, BMI, telegram
```

Поток: `Route → Controller → Service → Repository → PostgreSQL`.

## Аутентификация и роли

- Cookie-сессия (`express-session` + `connect-pg-simple`, таблица `user_sessions`).
- Middleware `authenticate` + `requireRole(['ADMIN'|'COACH'|'CLIENT'])`.
- Роли в `user_roles` ↔ `roles`.
- Telegram Mini App: `POST /api/auth/telegram` (валидация initData).
- Google OAuth login и отдельно Google Calendar OAuth для COACH.

## Ключевые домены в коде

| Домен | Service / Repository | Таблицы |
|-------|----------------------|---------|
| Auth / users | auth*, users* | users, user_roles |
| Exercises | exercises* | exercises |
| Workout todos | workoutTodos* | client_tasks, client_training_days, client_programs |
| Metrics | metrics* | progress_metrics |
| Coach–client | coachClients* | coach_clients |
| Chat | coachChat* | coach_messages |
| Notes | coachNotes* | coach_notes |
| Payments | payments*, subscriptionTier | payments |
| Nutrition | nutrition* | foods, nutrition_plans, nutrition_plan_items, food_entries |
| Profiles | coachProfiles*, clientProfiles* | *_profiles |
| Notifications | notifications* | user_notifications |
| Calendar | googleCalendar* | users.google_calendar_* |

## Загрузки файлов

- Фото тренера/клиента, медиа упражнений: multer → каталог uploads (в Docker — volume).
- URL нормализуются через `utils/mediaUrl.js`.

## Связь с документацией БД

После cleanup-миграции (см. `docs/database/03-normalization-proposal.md`) нужно:

1. Убрать чтение `exercise_name` / `planned_day` из репозиториев.
2. Перенести Google Calendar токены в отдельную таблицу.
3. Не ссылаться на `training_types`, templates, `progress_stats`.
