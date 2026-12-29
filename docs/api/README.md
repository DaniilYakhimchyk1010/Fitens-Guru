# HTTP API FitPlan

Базовый префикс: `/api`. Auth: cookie-сессия (кроме публичных auth/oauth и каталога).  
Ответы: JSON. Ошибки: `{ message }` / статус 4xx–5xx.

Роли: `ADMIN`, `COACH`, `CLIENT`.

---

## Health

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| GET | `/api/health` | нет | Проверка живости + БД |

---

## Auth — `/api/auth`

| Метод | Путь | Auth | Описание |
|-------|------|------|----------|
| POST | `/register` | нет | Регистрация |
| POST | `/login` | нет | Логин email/password. 403 — учётная запись отключена, 429 — больше 10 неудачных попыток за 15 минут |
| GET | `/me` | да | Текущий пользователь + роли/профиль |
| PATCH | `/me` | да | Обновление профиля учётки. Для новой почты или пароля нужен `currentPassword` (или вход через Google не раньше 10 минут назад) |
| POST | `/logout` | да | Выход |
| GET | `/oauth/google/status` | нет | Google login доступен? |
| GET | `/oauth/google` | нет | Старт Google OAuth |
| GET | `/oauth/google/callback` | нет | Callback |

---

## Users (ADMIN) — `/api/users`

| Метод | Путь | Роль | Описание |
|-------|------|------|----------|
| GET | `/` | ADMIN | Список пользователей |
| POST | `/` | ADMIN | Создать пользователя |
| PATCH | `/:id/role` | ADMIN | Сменить роль |
| DELETE | `/:id` | ADMIN | Удалить |

---

## Roles — `/api/roles`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Справочник ролей |

---

## Profiles

### Coach — `/api/coach/profile` (COACH)

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Свой профиль |
| PATCH | `/` (+ multipart photo) | Обновить свой профиль |

### Client — `/api/client-profiles`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Профиль клиента |
| PATCH | `/` (+ multipart photo) | Обновить |

---

## Admin stats

| Метод | Путь | Роль | Описание |
|-------|------|------|----------|
| GET | `/api/admin/coaches` | ADMIN | Список тренеров |
| GET | `/api/admin/coaches/:id` | ADMIN | Деталь тренера |
| PATCH | `/api/admin/coaches/:id` (+ multipart photo) | ADMIN | Обновить профиль тренера |
| GET | `/api/admin/clients` | ADMIN | Сводка по клиентам |
| GET | `/api/admin/clients/:id` | ADMIN | Деталь клиента |

---

## Coach ↔ Client — `/api/coach-clients`

| Метод | Путь | Роль | Описание |
|-------|------|------|----------|
| POST | `/` | ADMIN | Назначить тренера клиенту |
| GET | `/my-clients` | COACH | Список клиентов тренера |

---

## Programs — `/api/programs`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Программы клиента |
| POST | `/` | Создать |
| PATCH | `/:id` | Обновить |
| DELETE | `/:id` | Удалить |

---

## Workout todos — `/api/workout-todos`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Список задач (фильтры по клиенту/дню) |
| POST | `/` | Создать задачу(и): только тренер и администратор. Клиент добавляет в план свои тренировки через `/api/user-workouts/:id/schedule` |
| PATCH | `/:id/complete` | Отметить выполнение. Тело: `isCompleted`, `sessionDate` (ГГГГ-ММ-ДД) и `sets: [{ weight, reps }]` — сводка считается по самому тяжёлому подходу. Без `sets` берутся `actualWeight`, `actualSets`, `actualReps` |
| PATCH | `/:id/coach-comment` | Комментарий тренера |
| DELETE | `/:id` | Удалить |
| GET | `/training-days` | Дни тренировок |
| POST | `/training-days` | Добавить weekday |
| DELETE | `/training-days/:id` | Убрать день |

---

## Exercises — `/api/exercises`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Библиотека |
| POST | `/` | Создать (+ media upload) |
| PATCH | `/:id` | Обновить |
| DELETE | `/:id` | Удалить |

Поля нагрузки: `load_type` = `weighted` \| `bodyweight` \| `cardio`.

---

## Metrics — `/api/metrics`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | История замеров |
| POST | `/` | Новый замер: любые из `height`, `weight`, `chest`, `waist`, `hips` (целые) и `metricDate` |
| GET | `/strength` | Силовой прогресс по истории тренировок: `summary`, `weeks` (объём за 8 недель), `muscles` (подходы по мышцам за 30 дней), `exercises` (сессии, лучший результат, расчётный максимум на 1 повтор по Эпли, рекорды) |

---

## Notifications — `/api/notifications`

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Список |
| PATCH | `/read-all` | Прочитать все |
| GET | `/push` | Ключ для подписки браузера: `{ publicKey }`, `null` — пуши на сервере не настроены |
| POST | `/push` | Подписать браузер: тело — `PushSubscription.toJSON()` |
| DELETE | `/push` | Отписать браузер: `{ endpoint }` |

---

## Nutrition — `/api/nutrition`

Доступно, если питание входит в тариф текущего сотрудничества. Калории и БЖУ порции считает сервер по продукту и граммам.

| Метод | Путь | Роль | Описание |
|-------|------|------|----------|
| GET | `/foods?q=` | CLIENT, COACH | Поиск продуктов: общие и свои, значения на 100 г, до 60 |
| POST | `/foods` | CLIENT, COACH | Свой продукт `{ name, calories, protein?, fat?, carbs? }`. Виден только автору |
| DELETE | `/foods/:id` | CLIENT, COACH | Удалить свой продукт. В меню и дневнике записи остаются |
| GET | `/clients/:clientId/plan` | COACH | План клиента: `{ target, comment, items }` |
| PUT | `/clients/:clientId/plan` | COACH | Сохранить план целиком. Позиция: `{ id?, copyOf?, foodId, weekday 1–7, meal, portionSize }`; `copyOf` — позиция, с которой скопировано. Без `id` позиция новая, пропущенные удаляются |
| GET | `/clients/:clientId/diary?to=` | COACH | Дневник клиента за 7 дней: меню с отметками, свои записи, итоги |
| GET | `/?date=` | CLIENT | День: нормы, меню с отметками, свои записи, итоги |
| PUT | `/eaten` | CLIENT | Отметить или снять «съедено»: `{ date, itemIds, eaten }` |
| POST | `/entries` | CLIENT | Запись: `{ date, mealType, foodId, portionSize }` или `{ date, mealType, name, calories, protein?, fat?, carbs? }` |
| PUT | `/entries/:id` | CLIENT | Изменить запись |
| DELETE | `/entries/:id` | CLIENT | Удалить запись |

`meal` / `mealType`: `breakfast`, `lunch`, `snack`, `dinner`.

---

## Coach chat — `/api/coach-chat` (CLIENT, COACH)

Собеседник: `clientId` у тренера, `coachId` у клиента (без него — текущий тренер). Писать можно, пока идёт сотрудничество с чатом в тарифе; прежняя переписка всегда доступна для чтения.

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/dialogs` | Диалоги: собеседник, последнее сообщение, непрочитанные, `canWrite` |
| GET | `/unread` | `{ count, hasMessages }` |
| GET | `/` | Последние 50 сообщений. `before=<id>` — более ранние, `after=<id>` — новые. В ответе `hasMore`, `canWrite`, `peerReadId` |
| POST | `/` | Отправить `{ clientId / coachId, body }`, до 2000 символов. Уведомление — одно на серию непрочитанных |
| POST | `/media?clientId=` / `?coachId=` | Фото или видео, multipart: `file`, `body?` (подпись), `width?`, `height?`. Фото JPEG, PNG, GIF, WebP до 15 МБ; видео MP4, MOV, WebM до 75 МБ |
| GET | `/media/:id` | Файл сообщения. Доступен участникам переписки и администратору, поддерживает Range |
| POST | `/read` | Отметить прочитанными до сообщения `{ clientId / coachId, upTo }` |

---

## Coach notes — `/api/coach-notes` (COACH)

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/` | Список |
| POST | `/` | Создать |
| PATCH | `/:id` | Обновить |
| DELETE | `/:id` | Удалить |

---

## Google Calendar — `/api/google-calendar` (COACH)

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/callback` | OAuth callback |
| GET | `/status` | Подключён ли календарь |
| GET | `/connect` | URL подключения |
| POST | `/disconnect` | Отключить |
| GET | `/events` | Список событий |
| POST | `/events` | Создать |
| DELETE | `/events/:id` | Удалить |

---

## Контракты и БД

Детали полей сущностей: [../database/01-tables-and-fields.md](../database/01-tables-and-fields.md).  
Клиентские обёртки: `frontend/src/api/client.js`.

---

## Каталог тренеров — `/api/catalog` (без входа)

| Метод | Путь | Описание |
|-------|------|----------|
| GET | `/filters` | Варианты фильтров: направления, города, языки, диапазон цен, форматы, сортировки |
| GET | `/coaches` | Поиск. Параметры: `q`, `specs` (через запятую), `format` (`online`/`offline`/`hybrid`), `city`, `priceMax` (копейки), `ratingMin`, `experienceMin`, `language`, `available=1`, `nutrition=1`, `verified=1`, `withReviews=1`, `sort` (`recommended`, `rating`, `reviews`, `price_asc`, `price_desc`, `experience`), `limit` (до 60, по умолчанию 30), `offset`. Ответ: `{ items, total, sort, relaxHints }`; `relaxHints` — сколько нашлось бы без каждого фильтра |
| GET | `/coaches/:coachId` | Страница тренера: карточка, достижения, тарифы, сертификаты с файлами, первые отзывы и блок `viewer` (можно ли отправить заявку, открытая заявка, можно ли оставить отзыв) |
| GET | `/coaches/:coachId/reviews` | Отзывы с распределением оценок; `rating` — только с этой оценкой, `limit`, `offset` |

## Сотрудничество клиента — `/api/engagements`

| Метод | Путь | Роль | Тело | Описание |
|-------|------|------|------|----------|
| GET | `/` | CLIENT | — | Мои заявки и сотрудничества |
| GET | `/access` | CLIENT | — | Что открыто клиенту: `{ hasCoach, coachId, features: { selfPlan, coach, training, chat, nutrition } }`. Свой план (`selfPlan`) — пока тренировки не входят в тариф тренера; тренировки, чат и питание — только из тарифа текущего тренера |
| POST | `/` | CLIENT | `{ coachId, offerId, message? }` | Отправить заявку (сообщение до 1000 символов) |
| POST | `/:id/cancel` | CLIENT | — | Отменить заявку, которая ещё не началась |
| POST | `/:id/pay` | CLIENT | — | Создать счёт после согласия тренера; ответ содержит `checkoutToken` для `/api/checkout/mock` |
| PUT | `/:id/review` | CLIENT | `{ rating, text? }` | Оставить или изменить отзыв (через 7 дней или после завершения) |
| POST | `/:id/end` | CLIENT, COACH | — | Завершить текущее сотрудничество |

## Кабинет тренера — `/api/coach`

| Метод | Путь | Тело | Описание |
|-------|------|------|----------|
| GET | `/offers` | — | Мои тарифы |
| POST | `/offers` | `{ title, description?, price (копейки, целое), billingPeriod? (month / one_time), includesTraining, includesNutrition, includesChat, duration?, sessionsPerWeek? }` | Создать тариф (активных — до 6) |
| PUT | `/offers/:id` | то же | Изменить тариф |
| POST | `/offers/:id/active` | `{ active }` | Показать / скрыть тариф в каталоге |
| GET | `/engagements?status=open\|current\|history` | — | Заявки, текущие клиенты, история |
| POST | `/engagements/:id/accept` | `{ message? }` | Принять заявку |
| POST | `/engagements/:id/reject` | `{ reason }` | Отклонить, причина от 5 символов |
| GET | `/reviews` | — | Мои отзывы и рейтинг |
| PUT | `/reviews/:id/reply` | `{ text }` | Ответить на отзыв (до 1000 символов) |

## Свои тренировки клиента — `/api/user-workouts`

Только роль CLIENT. Статусы: `private`, `review`, `public`, `rejected`.

| Метод | Путь | Тело | Описание |
|-------|------|------|----------|
| GET | `/` | — | Мои тренировки |
| GET | `/public?q=&muscle=&sort=popular\|new&offset=` | — | Опубликованные тренировки, `{ items, hasMore }`, по 20 |
| GET | `/:id` | — | Своя или опубликованная тренировка |
| POST | `/` | `{ title, description, items }` | Создать. `items`: 1–30 записей `{ exerciseId, sets, reps, weight }`; у кардио `reps` — минуты |
| PUT | `/:id` | то же | Изменить; если тренировка в плане, план обновится |
| DELETE | `/:id` | — | Удалить вместе с заданиями плана; история выполнения остаётся |
| POST | `/:id/publish` | — | Опубликовать (после автопроверки: `public` или `review`) |
| POST | `/:id/unpublish` | — | Снять с публикации |
| POST | `/:id/copy` | — | Сохранить копию себе; повторно чужую тренировку — 409 |
| PUT | `/:id/schedule` | `{ weekdays: [1..7] }` | Дни недели в плане; пустой список убирает из плана. Если план ведёт тренер — 403 |

## Модерация — `/api/admin/moderation`

Только роль ADMIN. Проверяются карточки тренеров, тарифы, отзывы, ответы на отзывы и публикуемые тренировки.

| Метод | Путь | Тело | Описание |
|-------|------|------|----------|
| GET, PUT | `/settings` | `{ autoApprove, checkContacts }` | Автоодобрение и проверка контактов |
| GET, POST | `/stop-words` | `{ phrases, action }` | Список; добавить слова через запятую. `action`: `block` или `review`, `*` в конце — любое окончание |
| PATCH, DELETE | `/stop-words/:id` | `{ action }` | Изменить действие, удалить |
| POST | `/check` | `{ text }` | Проверить текст: `{ verdict, hits }` |
| GET | `/events` | — | Журнал автоматических решений |
| GET | `/workouts?status=review\|public\|rejected` | — | Тренировки пользователей |
| POST | `/workouts/:id/approve`, `/workouts/:id/reject` | `{ comment }` | Решение; при отказе причина от 5 символов |

## Отзывы для администратора — `/api/admin/reviews`

| Метод | Путь | Тело | Описание |
|-------|------|------|----------|
| GET | `/` | — | Все отзывы, включая скрытые |
| POST | `/:id/hidden` | `{ hidden, reason }` | Скрыть или показать отзыв; при скрытии причина от 5 символов |
