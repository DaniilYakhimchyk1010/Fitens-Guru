const path = require("path");
const { spawnSync } = require("child_process");
const env = require("../config/env");
const pool = require("./pool");
const { ensureLegacySchema } = require("./legacySchema");

const BASELINE_MIGRATION = "0_init";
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
 * Приводит БД к актуальной схеме:
 *  1) старая база (есть users, нет _prisma_migrations): идемпотентные legacy-миграции,
 *     затем baseline 0_init помечается применённой — она уже отражает эту схему;
 *  2) prisma migrate deploy применяет все новые миграции из prisma/migrations.
 * Пустая база получает всю схему из 0_init.
 */
async function runMigrations() {
  const hasUsers = await tableExists("users");
  const hasPrismaHistory = await tableExists("_prisma_migrations");

  if (hasUsers) {
    await ensureLegacySchema(pool);
  }
  if (hasUsers && !hasPrismaHistory) {
    console.log(`[migrate] существующая БД: помечаю ${BASELINE_MIGRATION} как применённую`);
    runPrismaCli(["migrate", "resolve", "--applied", BASELINE_MIGRATION]);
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
