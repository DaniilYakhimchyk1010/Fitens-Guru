# Документация базы данных FitPlan

| Документ | Содержание |
|----------|------------|
| [00-overview.md](00-overview.md) | Обзор доменов, оценка качества, главные проблемы |
| [01-tables-and-fields.md](01-tables-and-fields.md) | Описание каждой таблицы и полей |
| [02-relationships.md](02-relationships.md) | Виды связей и карта FK |
| [05-er-diagram.md](05-er-diagram.md) | ER-схема: связи таблиц по полям (Mermaid) |
| [03-normalization-proposal.md](03-normalization-proposal.md) | Нормализация, удаление лишнего, целевая модель |
| [04-migration-plan.md](04-migration-plan.md) | Пошаговый план cleanup-миграции |

Источник истины схемы: `database/init/000_full_schema.sql` + runtime ALTER в `backend/src/server.js` (например `exercises.load_type`).
