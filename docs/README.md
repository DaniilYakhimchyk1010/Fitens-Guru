# Документация проекта FitPlan

Курсовой проект: SPA + Telegram Mini App для планирования тренировок (роли `CLIENT`, `COACH`, `ADMIN`).

## Структура документации

| Папка | Содержание |
|-------|------------|
| [database/](database/) | Схема БД, таблицы, связи, нормализация |
| [backend/](backend/) | Архитектура API-сервера (Express) |
| [frontend/](frontend/) | React SPA / Mini App |
| [api/](api/) | HTTP-эндпоинты и контракты |
| [changelog/](changelog/) | Журнал фундаментальных изменений и документации |

Ключевые изменения продукта: [changelog/2026-11-12-remove-meal-plans.md](changelog/2026-11-12-remove-meal-plans.md) (удаление планов питания).  

## Стек (факт)

- **Frontend:** React 19, Vite 5, Telegram WebApp API
- **Backend:** Node.js, Express 5, `pg`, express-session, multer, Stripe
- **БД:** PostgreSQL 16
- **Инфра:** Docker Compose (nginx, frontend, backend, postgres)

## Быстрый старт чтения

1. [database/00-overview.md](database/00-overview.md) — обзор предметной области и текущих проблем схемы  
2. [database/01-tables-and-fields.md](database/01-tables-and-fields.md) — описание каждой таблицы и полей  
3. [database/02-relationships.md](database/02-relationships.md) — виды связей  
4. [database/05-er-diagram.md](database/05-er-diagram.md) — ER-схема (связи по полям)  
5. [database/03-normalization-proposal.md](database/03-normalization-proposal.md) — предложение нормализации и удаления лишнего  
6. [api/README.md](api/README.md) — карта REST API  
