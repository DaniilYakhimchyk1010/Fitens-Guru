const app = require("./app");
const env = require("./config/env");
const authService = require("./services/authService");
const { runMigrations } = require("./db/migrate");
const coachListingService = require("./services/coachListingService");

const DEFAULT_LISTING_JOB_INTERVAL_MS = 60 * 60 * 1000; // раз в час

/**
 * Обслуживание размещений тренеров: закрыть истёкшие подписки, напомнить о скором окончании,
 * погасить брошенные счета учебной кассы. Обычный setInterval — без внешних планировщиков.
 */
function startListingJob() {
  if (process.env.NODE_ENV === "test") return;
  const parsed = Number(process.env.LISTING_JOB_INTERVAL_MS);
  const intervalMs = Number.isFinite(parsed) && parsed >= 10_000 ? parsed : DEFAULT_LISTING_JOB_INTERVAL_MS;
  let running = false;
  const tick = async () => {
    if (running) return; // предыдущий прогон ещё идёт
    running = true;
    try {
      const result = await coachListingService.runListingMaintenance();
      if (result.expired || result.reminded || result.stalePayments) {
        console.log("[listing-job]", result);
      }
    } catch (error) {
      console.error("[listing-job] failed", error);
    } finally {
      running = false;
    }
  };
  tick();
  setInterval(tick, intervalMs).unref();
}

async function start() {
  // Схема БД: legacy-совместимость + Prisma Migrate (см. src/db/migrate.js).
  // DB_AUTO_MIGRATE=0 — пропустить (например, если миграции запускаются отдельным шагом).
  if (process.env.DB_AUTO_MIGRATE !== "0") {
    await runMigrations();
  }

  const adminInfo = await authService.ensureAdminUser();
  if (adminInfo.created) {
    console.log(`Admin user created: ${adminInfo.email}`);
  }

  const host = process.env.BIND_HOST || "0.0.0.0";
  app.listen(env.port, host, () => {
    console.log(`Server listening on http://${host}:${env.port}`);
    startListingJob();
  });
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
