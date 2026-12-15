/**
 * Обёртка над Prisma CLI: подставляет DATABASE_URL из тех же DB_* переменных (.env),
 * что использует приложение. Примеры:
 *   npm run prisma -- studio
 *   npm run prisma -- migrate dev --create-only --name add_coach_offers
 *   npm run prisma -- migrate status
 */
const path = require("path");
const { spawnSync } = require("child_process");
const env = require("../src/config/env");

const cli = require.resolve("prisma/build/index.js");
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: path.resolve(__dirname, ".."),
  env: { ...process.env, DATABASE_URL: env.databaseUrl },
  stdio: "inherit",
});
process.exit(result.status ?? 1);
