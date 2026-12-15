/**
 * Переносит локальные данные на хостинг: базу из контейнера fitness_postgres и файлы из backend/uploads.
 * Настройки берёт из deploy/render/.env.render (образец в docs/deploy-render.md).
 * Запуск из корня проекта: node deploy/render/copy-data.mjs
 * Локальные данные не меняются. Непустую базу на хостинге скрипт не трогает.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, statSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const backend = resolve(here, "../../backend");
const require = createRequire(join(backend, "package.json"));

const envFile = join(here, ".env.render");
if (!existsSync(envFile)) fail("Нет файла deploy/render/.env.render");
require("dotenv").config({ path: envFile, override: true, quiet: true });

function fail(message) {
  console.error(message);
  process.exit(1);
}

const CONTAINER = process.env.SOURCE_CONTAINER || "fitness_postgres";
const SOURCE_DB = process.env.SOURCE_DB || "fitness_db";
const target = (process.env.DATABASE_URL || "").replace(/-pooler(\.[^/@]*neon\.tech)/, "$1");
if (!target) fail("В .env.render не задан DATABASE_URL");
// Пароль локального администратора часто учебный: на открытом сайте он должен быть новым.
const adminPassword = process.env.ADMIN_PASSWORD || "";
if (adminPassword.length < 12) fail("В .env.render нужен ADMIN_PASSWORD не короче 12 символов");
const ADMIN_HASH = require("bcryptjs").hashSync(adminPassword, 10);

/** Адрес базы передаётся через окружение, чтобы пароль не попал в список процессов. */
function inContainer(script) {
  const result = spawnSync("docker", ["exec", "-e", "TARGET", "-e", "SOURCE_DB", "-e", "ADMIN_HASH", CONTAINER, "bash", "-c", script], {
    env: { ...process.env, TARGET: target, SOURCE_DB, ADMIN_HASH },
    encoding: "utf8",
  });
  if (result.error) fail(`Не удалось запустить docker: ${result.error.message}`);
  if (result.status !== 0) fail(result.stderr.trim() || "Команда в контейнере завершилась с ошибкой");
  return result.stdout.trim();
}

const tables = Number(
  inContainer(`psql "$TARGET" -Atc "select count(*) from information_schema.tables where table_schema = 'public'"`)
);
if (tables > 0) {
  console.log("База на хостинге уже не пустая: пропускаю перенос базы");
} else {
  console.log("Переношу базу...");
  inContainer(
    `set -o pipefail; pg_dump -U "$POSTGRES_USER" -d "$SOURCE_DB" --no-owner --no-privileges --exclude-table-data=user_sessions` +
      ` | psql "$TARGET" -q -v ON_ERROR_STOP=1 --single-transaction > /dev/null`
  );
  inContainer(
    `psql "$TARGET" -q -v ON_ERROR_STOP=1 -v hash="$ADMIN_HASH" <<'SQL'
update users set password_hash = :'hash' where id in (
  select ur.user_id from user_roles ur join roles r on r.id = ur.role_id where r.code = 'ADMIN');
SQL`
  );
  console.log("База перенесена, администраторам задан пароль из ADMIN_PASSWORD");
}

const storage = require("./src/utils/fileStorage.js");
if (!storage.isRemote) {
  console.log("S3_* не заданы: файлы не переношу");
} else {
  const root = join(backend, "uploads");
  let count = 0;
  for (const folder of ["exercises", "coaches", "clients", "certificates", "chat"]) {
    const dir = join(root, folder);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (!statSync(join(dir, name)).isFile()) continue;
      await storage.saveRemote(folder, name);
      count += 1;
      console.log(`Файл ${count}: ${folder}/${name}`);
    }
  }
  console.log(`Файлов перенесено: ${count}`);
}
