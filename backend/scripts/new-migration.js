/**
 * Создаёт новую SQL-миграцию из разницы между prisma/migrations и prisma/schema.prisma.
 *
 *   npm run db:new-migration -- add_something
 *
 * Почему не `prisma migrate dev`: он сверяет схему с рабочей БД и при расхождениях
 * (таблица сессий user_sessions, CHECK-ограничения, частичные индексы — их Prisma
 * не описывает) предлагает СБРОСИТЬ базу. Здесь рабочая БД не трогается:
 * миграции прогоняются во временной «теневой» базе, которая потом удаляется.
 *
 * После генерации миграцию нужно просмотреть и при необходимости дописать вручную
 * то, что Prisma не умеет: CHECK, частичные индексы, начальные данные.
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { Client } = require("pg");
const env = require("../src/config/env");

/**
 * Объекты, которые Prisma не описывает в schema.prisma и поэтому пытается удалить.
 * Такие DROP вырезаются из сгенерированной миграции.
 */
const MANUALLY_MANAGED = [
  "uq_client_training_days_client_weekday",
  "idx_user_notifications_unread",
  "idx_users_telegram_id",
  "uq_coach_platform_subs_one_current",
  "uq_coach_engagements_one_open_per_pair",
  "uq_coach_engagements_one_current_coach",
];

const BACKEND_DIR = path.resolve(__dirname, "..");
const MIGRATIONS_DIR = path.join(BACKEND_DIR, "prisma", "migrations");

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function stripManualDrops(sql) {
  const removed = [];
  const kept = sql
    .split(/\n(?=-- )/)
    .filter((block) => {
      const hit = MANUALLY_MANAGED.find(
        (name) => block.includes(`DROP INDEX "${name}"`) || block.includes(`DROP INDEX IF EXISTS "${name}"`)
      );
      if (hit) removed.push(hit);
      return !hit;
    })
    .join("\n");
  return { sql: kept, removed };
}

async function main() {
  const name = String(process.argv[2] || "").trim();
  if (!/^[a-z0-9_]+$/.test(name)) {
    console.error("Укажите имя миграции: npm run db:new-migration -- add_something (a-z, 0-9, _)");
    process.exit(1);
  }

  const shadowDb = `${env.db.database}_shadow_${Date.now()}`.toLowerCase();
  const admin = new Client({ ...env.db, database: "postgres" });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${shadowDb}"`);

  try {
    const shadowUrl = env.databaseUrl.replace(
      /\/[^/?]+(\?|$)/,
      `/${encodeURIComponent(shadowDb)}$1`
    );
    const cli = require.resolve("prisma/build/index.js");
    const result = spawnSync(
      process.execPath,
      [
        cli, "migrate", "diff",
        "--from-migrations", MIGRATIONS_DIR,
        "--to-schema-datamodel", path.join(BACKEND_DIR, "prisma", "schema.prisma"),
        "--shadow-database-url", shadowUrl,
        "--script",
      ],
      { cwd: BACKEND_DIR, encoding: "utf8", env: { ...process.env, DATABASE_URL: env.databaseUrl } }
    );
    if (result.status !== 0) {
      console.error(result.stderr || result.stdout);
      process.exit(1);
    }

    const { sql, removed } = stripManualDrops(result.stdout.trim());
    if (!sql || sql === "-- This is an empty migration.") {
      console.log("Схема и миграции совпадают — новая миграция не нужна.");
      return;
    }

    const dir = path.join(MIGRATIONS_DIR, `${timestamp()}_${name}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "migration.sql"), `${sql}\n`);
    console.log(`Создана миграция: ${path.relative(BACKEND_DIR, dir)}/migration.sql`);
    if (removed.length) {
      console.log(`Вырезаны DROP объектов, управляемых вручную: ${removed.join(", ")}`);
    }
    console.log("Просмотрите SQL, допишите CHECK/частичные индексы/данные и примените: npm run db:migrate");
  } finally {
    await admin.query(`DROP DATABASE IF EXISTS "${shadowDb}" WITH (FORCE)`);
    await admin.end();
  }
}

main().catch((error) => {
  console.error("[new-migration] ошибка:", error.message);
  process.exit(1);
});
