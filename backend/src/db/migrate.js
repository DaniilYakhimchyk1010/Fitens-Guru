const path = require("path");
const { spawnSync } = require("child_process");
const env = require("../config/env");
const pool = require("./pool");

const BACKEND_DIR = path.resolve(__dirname, "..", "..");

async function tableExists(tableName) {
  const { rows } = await pool.query(
    `SELECT to_regclass($1) IS NOT NULL AS exists`,
    [`public.${tableName}`]
  );
  return Boolean(rows[0]?.exists);
}

function runPrismaCli(args) {
  const cli = require.resolve("prisma/build/index.js", { paths: [BACKEND_DIR] });
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: BACKEND_DIR,
    env: { ...process.env, DATABASE_URL: env.databaseUrl },
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`prisma ${args.join(" ")} завершился с кодом ${result.status}`);
  }
}

/**
 * Приводит БД к актуальной схеме: prisma migrate deploy применяет миграции из prisma/migrations.
 * Это единственный источник схемы, пустая база создаётся целиком начиная с 0_init.
 */
async function runMigrations() {
  if ((await tableExists("users")) && !(await tableExists("_prisma_migrations"))) {
    throw new Error("В базе есть таблицы, но нет истории миграций Prisma. Укажите пустую базу или восстановите копию");
  }
  runPrismaCli(["migrate", "deploy"]);
}

module.exports = { runMigrations };

if (require.main === module) {
  runMigrations()
    .then(() => pool.end())
    .catch((error) => {
      console.error("[migrate] ошибка:", error.message);
      process.exit(1);
    });
}
