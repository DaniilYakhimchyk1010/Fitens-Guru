# Frontend (React SPA)

## Назначение

Единый клиент FitPlan: веб и мобильное приложение. UI зависит от роли (`CLIENT` / `COACH` / `ADMIN`) и тарифа подписки.

## Стек

- React 19 + Vite 6
- CSS: `styles.css`, тема `theme-accmate.css`
- API: `src/api/client.js` (credentials: include)

## Структура

```
frontend/src/
  App.jsx                 # выбор кабинета по роли
  main.jsx
  api/client.js           # обёртки fetch к /api/*
  cabinets/               # AuthPage, CabinetLayout, настройки; client/, coach/, admin/
  hooks/                  # данные и сессия: useSession, useClientData, useCoachClients, useAdminData…
  components/             # хабы, модалки, навигация
  constants/              # muscleGroups, loadTypes
  utils/                  # mediaUrl, ageLabels
  theme-accmate.css
  styles.css
```

## Роли и UX

| Роль | Основные экраны |
|------|-----------------|
| CLIENT | Тренировки (ClientWorkoutHub), питание, прогресс, чат с тренером, профиль, оплата |
| COACH | Клиенты, чат, заметки, упражнения, календарь Google, профиль |
| ADMIN | Пользователи, назначение тренер–клиент, статистика |

На узком экране для COACH/ADMIN включается компактный UI (`staffCompactUi`): меньше вкладок, чат/тренировки доступны в адаптированной вёрстке.

## Важные константы

- `constants/loadTypes.js` — `weighted` / `bodyweight` / `cardio`; для bodyweight/cardio UI не требует «лишний вес».
- `constants/muscleGroups.js` — группы мышц библиотеки.

## Медиа

- Фото профилей и упражнения: относительные URL с бэка; `utils/mediaUrl.js` собирает абсолютный путь через nginx/proxy.

## Связь с API

Все вызовы идут через `api/client.js` → эндпоинты из [../api/README.md](../api/README.md). Прямого доступа к БД нет.
