# Мобильное приложение (Android)

То же React-приложение, упакованное в нативную оболочку [Capacitor](https://capacitorjs.com). Код экранов общий с веб-версией.

## Что нужно один раз

1. **Android Studio** (в нём есть Android SDK и JDK 21). Java 24 из системы не подходит: Gradle 8.11 на ней не запускается — собираем через Android Studio.
2. Бэкенд запущен: `npm --prefix backend run dev` (порт 4000).

## Адрес сервера

Файл `frontend/.env.mobile`, переменная `VITE_API_BASE_URL`:

| Где запускаете | Значение |
|---|---|
| Эмулятор Android | `http://10.0.2.2:4000/api` (по умолчанию) |
| Телефон в той же Wi‑Fi сети | `http://<IP компьютера>:4000/api`; бэкенд должен слушать `0.0.0.0`, порт 4000 открыт в брандмауэре |
| Сервер в интернете | `https://<домен>/api` |

## Сборка и запуск

```powershell
cd frontend
npm run android
```

Команда собирает фронтенд в режиме `mobile`, копирует его в `android/` и открывает проект в Android Studio. Дальше — **Run ▶** (эмулятор или телефон по USB) или **Build → Build APK(s)**.

После правок в коде достаточно `npm run build:mobile` и снова **Run**.

## Как устроено

- `capacitor.config.json` — id `by.fitnesguru.app`, название, цвета, плагины.
- Запросы к API идут через нативный HTTP (`CapacitorHttp`), cookie сессии хранит Android — CORS и SameSite не мешают.
- `src/native.js` — системная кнопка «Назад» (закрывает шторку → возвращает с вложенного экрана → сворачивает приложение), статус-бар, заставка.
- `src/utils/mediaUrl.js` — фото и видео `/api/uploads/...` берутся с адреса из `VITE_API_BASE_URL`.
- Иконка и заставка генерируются из `public/logo-fitnes-guru.jpg`: `python scripts/make-android-assets.py`, затем `npx cap sync android`.
- Скрипт Telegram в приложении не загружается.

## Ограничения

- `cleartext` и `allowMixedContent` включены для разработки по `http`. Для публикации в магазин — сервер на `https` и выключить оба флага.
- Вход через Google и подключение Google Календаря открывают страницу Google внутри приложения; для магазина их нужно перевести на `@capacitor/browser` и deep link.
- iOS не настроен: для сборки нужен Mac (`npx cap add ios`).
