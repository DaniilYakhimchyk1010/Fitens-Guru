# Инфраструктура (Docker, Nginx, HTTPS)

## Полный стек в Docker

Корневой `docker-compose.yml` поднимает:

- **postgres** — PostgreSQL 16; таблицы создаёт backend миграциями Prisma при старте;
- **backend** — Node.js (Express) API только во внутренней сети (HTTP `4000`);
- **nginx** — TLS (HTTPS), статика React из `dist`, прокси **`/api/` → `http://backend:4000/api/`** (HTTPS снаружи, HTTP до Node).

Конфиг nginx: `deploy/nginx/default.conf`. Образ со сборкой фронта: `deploy/nginx/Dockerfile`.

## Запуск

Из корня репозитория:

```bash
docker compose up -d --build
```

Откройте в браузере **https://localhost** (или `https://127.0.0.1`). Будет предупреждение о самоподписанном сертификате — для курсовой это нормально; в продакшене замените сертификаты в образе или смонтируйте том с Let's Encrypt.

HTTP-порт **80** перенаправляет на **443**.

Переменные (опционально, в `.env` рядом с compose):

- `SESSION_SECRET` — длинная случайная строка для сессий;
- `FRONTEND_ORIGIN` — список origin через запятую (по умолчанию `https://localhost,https://127.0.0.1`).

Локальная разработка без Docker: фронт по-прежнему может ходить на `http://localhost:4000/api` (режим `vite`); при необходимости задайте `VITE_API_BASE_URL` в `frontend/.env.development`.

---

## Доверенный HTTPS (без предупреждения в браузере)

Nginx ожидает два файла в каталоге **`deploy/nginx/ssl/`** на вашем компьютере (они монтируются в контейнер как `/etc/nginx/ssl/`):

| Файл       | Содержимое |
|-----------|------------|
| `cert.pem` | сертификат (для Let’s Encrypt — обычно **`fullchain.pem`**) |
| `key.pem`  | закрытый ключ (для Let’s Encrypt — **`privkey.pem`**) |

Имена должны быть именно **`cert.pem`** и **`key.pem`** (можно скопировать/переименовать готовые файлы).

После подстановки своих файлов перезапустите nginx:

```bash
docker compose up -d --force-recreate nginx
```

### Вариант A — только ваш ПК, `localhost` (mkcert)

Подходит для разработки и демонстрации: в систему ставится **локальный центр сертификации**, браузер доверяет сертификатам для `localhost`.

#### A1. Windows — скрипт (как в ЛР3, под этот проект)

Из **корня репозитория** (путь подставьте свой):

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\nginx\ssl\generate-trusted-cert.ps1
```

Скрипт:

- ищет `mkcert` в **PATH**, затем в **`tools\mkcert.exe`** в корне проекта (см. `tools\README.md`);
- выполняет **`mkcert -install`** (может понадобиться PowerShell **от администратора**);
- создаёт в `deploy\nginx\ssl\` сразу **`cert.pem`** и **`key.pem`** для `localhost`, `127.0.0.1` и **`::1`** (без ручного `copy`).

Если `mkcert` не в PATH:

```powershell
powershell -ExecutionPolicy Bypass -File .\deploy\nginx\ssl\generate-trusted-cert.ps1 -MkcertPath "C:\полный\путь\mkcert.exe"
```

Дальше из корня проекта:

```powershell
docker compose up -d --force-recreate nginx
```

Откройте **https://localhost** (порт **443**, не как в примере ЛР с `:20443`).

#### Firefox на Windows (импорт корня mkcert)

На Windows `mkcert -install` ставит ЦС в **хранилище Windows**; **Firefox** использует **своё** хранилище, поэтому нужен **один раз** импорт **`rootCA.pem`**.

1. Узнайте папку с корневым сертификатом mkcert. В **PowerShell** или **cmd**:

   ```powershell
   mkcert -CAROOT
   ```

   Выведется путь (например `C:\Users\<имя>\AppData\Local\mkcert`). Откройте эту папку в Проводнике — внутри должен быть файл **`rootCA.pem`**.

   Быстро открыть папку из PowerShell:

   ```powershell
   explorer.exe (mkcert -CAROOT)
   ```

2. В **Firefox**: меню **☰** → **Настройки** → слева **«Приватность и защита»** → прокрутите вниз до блока **«Сертификаты»** → кнопка **«Просмотр сертификатов…»**.

3. Вкладка **«Центры сертификации»** → **«Импорт…»** → выберите **`rootCA.pem`** из папки из шага 1 → **«Открыть»**.

4. В диалоге доверия отметьте **«Доверять этому центру сертификации при идентификации веб-сайтов»** (или аналогичную галочку про **веб-сайты**) → **«ОК»** → **«ОК»** в окне сертификатов.

5. **Полностью закройте** Firefox и откройте снова → зайдите на **https://localhost**.

Импортировать нужно именно **`rootCA.pem`** (корень mkcert), а не **`cert.pem`** с сайта.

#### A2. Вручную (если без скрипта)

1. Установите **mkcert** (любой способ):
   - [релизы mkcert](https://github.com/FiloSottile/mkcert/releases) — скачать `mkcert-v*-windows-amd64.exe`, переименовать в `mkcert.exe`, положить в папку из `PATH`;
   - или **Chocolatey**: `choco install mkcert`;
   - или **Scoop**: `scoop install mkcert`.
2. Один раз создайте локальный CA (в PowerShell **от администратора**):

   ```powershell
   mkcert -install
   ```

3. В каталоге сертификатов проекта:

   ```powershell
   cd "<папка проекта>\deploy\nginx\ssl"
   mkcert localhost 127.0.0.1
   ```

   Появятся файлы вида `localhost+1.pem` и `localhost+1-key.pem` (цифра может отличаться).

4. Переименуйте их в имена для nginx (подставьте свои имена файлов из шага 3):

   ```powershell
   Copy-Item ".\localhost+1.pem" -Destination ".\cert.pem" -Force
   Copy-Item ".\localhost+1-key.pem" -Destination ".\key.pem" -Force
   ```

5. Пересоздайте контейнер nginx: `docker compose up -d --force-recreate nginx` из корня проекта.

6. Откройте **https://localhost** — предупреждения быть не должно (на **этом** ПК, в **Chrome/Edge** после `mkcert -install`). **Firefox** на Windows часто требует [ручной импорт `rootCA.pem`](https://github.com/FiloSottile/mkcert#windows) из папки `mkcert -CAROOT`.

**Важно:** проверьте **дату/время Windows**; если системная дата **раньше** «Действителен с» на сертификате, браузер покажет ошибку. Включите автоматическую синхронизацию времени.

**Важно:** на других компьютерах без вашего CA предупреждение снова появится. Для «у всех без предупреждения» нужен вариант B.

### Вариант B — реальный домен в интернете (Let’s Encrypt, бесплатно)

Нужны: **домен** (например `fitness.example.ru`), **A-запись** на IP вашего сервера, открытые порты **80** и **443** на сервере.

Кратко через официальный образ **Certbot** (пример, команды выполняются на сервере с Docker):

1. Остановите временно ваш nginx-контейнер, если он занимает порт 80, или используйте DNS-валидацию (сложнее для новичка).

2. Получение сертификата в режиме **standalone** (Certbot сам слушает `:80`):

   ```bash
   docker run --rm -p 80:80 -v certbot_data:/etc/letsencrypt certbot/certbot certonly --standalone -d fitness.example.ru --email you@mail.ru --agree-tos --non-interactive
   ```

3. Файлы окажутся в томе `certbot_data`, путь внутри тома:  
   `/etc/letsencrypt/live/fitness.example.ru/fullchain.pem` и `privkey.pem`.

4. Скопируйте их на машину с проектом (или смонтируйте том) и положите в `deploy/nginx/ssl/` как **`cert.pem`** и **`key.pem`**.

5. В `.env` рядом с `docker-compose.yml` добавьте свой origin, например:

   ```env
   FRONTEND_ORIGIN=https://fitness.example.ru
   ```

6. В `deploy/nginx/default.conf` в директивах `server_name` укажите тот же хост (или несколько через пробел), затем пересоберите образ nginx или перезапустите стек.

Для продакшена часто используют **nginx + certbot** с плагином **webroot** или отдельный контейнер, который обновляет сертификаты каждые 60–90 дней — это уже настройка сервера, не обязательная для курсовой.

### Почему самоподписанный из образа даёт предупреждение

Браузер доверяет только известным центрам сертификации (Let’s Encrypt, коммерческие CA). Самоподписанный сертификат ни к чему не «привязан» в доверии — поэтому предупреждение. **mkcert** добавляет свой CA в хранилище доверия **вашей** ОС; **Let’s Encrypt** выдаёт уже глобально доверенные цепочки для **вашего домена**.
