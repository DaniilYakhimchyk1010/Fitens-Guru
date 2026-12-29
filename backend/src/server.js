const app = require("./app");
const env = require("./config/env");
const authService = require("./services/authService");
const { runMigrations } = require("./db/migrate");
const googleCalendarRepository = require("./repositories/googleCalendarRepository");
const coachListingService = require("./services/coachListingService");
const engagementsService = require("./services/engagementsService");

const DEFAULT_JOB_INTERVAL_MS = 60 * 60 * 1000; // раз в час

const JOBS = [
  ["listing-job", () => coachListingService.runListingMaintenance()],
  ["engagement-job", () => engagementsService.runEngagementMaintenance()],
];

/**
 * Обслуживание сроков: закрыть истёкшие размещения тренеров и сотрудничества, напомнить о скором
 * окончании, погасить брошенные счета учебной кассы. Обычный setInterval — без внешних планировщиков.
 */
function startJobs() {
  if (process.env.NODE_ENV === "test") return;
  const parsed = Number(process.env.LISTING_JOB_INTERVAL_MS);
  const intervalMs = Number.isFinite(parsed) && parsed >= 10_000 ? parsed : DEFAULT_JOB_INTERVAL_MS;
  let running = false;
  const tick = async () => {
    if (running) return; // предыдущий прогон ещё идёт
    running = true;
    for (const [name, run] of JOBS) {
      try {
        const result = await run();
        if (Object.values(result).some(Boolean)) console.log(`[${name}]`, result);
      } catch (error) {
        console.error(`[${name}] failed`, error);
      }
    }
    running = false;
  };
  tick();
  setInterval(tick, intervalMs).unref();
}

async function start() {
  // Схема БД: миграции Prisma (см. src/db/migrate.js).
  // DB_AUTO_MIGRATE=0 — пропустить (например, если миграции запускаются отдельным шагом).
  if (process.env.DB_AUTO_MIGRATE !== "0") {
    await runMigrations();
  }

  await googleCalendarRepository.encryptLegacyTokens();

  const adminInfo = await authService.ensureAdminUser();
  if (adminInfo.created) {
    console.log(`Admin user created: ${adminInfo.email}`);
  }

  const host = process.env.BIND_HOST || "0.0.0.0";
  app.listen(env.port, host, () => {
    console.log(`Server listening on http://${host}:${env.port}`);
    startJobs();
  });
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
