/**
 * Демо-тренеры для каталога (только для разработки и показа, НЕ для production).
 * Создаёт трёх вымышленных тренеров с одобренной карточкой, размещением на 30 дней
 * и тарифами. Повторный запуск ничего не дублирует.
 *
 *   node scripts/seed-demo-coaches.js
 *   docker compose exec -e DEMO_PASSWORD=<пароль> backend node scripts/seed-demo-coaches.js
 *
 * Вход за демо-тренера: почта из списка ниже, пароль — из переменной окружения DEMO_PASSWORD.
 * Фото не задаются: в карточке показываются инициалы. Своё фото тренер загружает в приложении.
 * Отзывы не создаются: их оставляют клиенты по реальному сотрудничеству.
 */
const bcrypt = require("bcryptjs");
const { prisma } = require("../src/db/prisma");

const DEMO_PASSWORD = process.env.DEMO_PASSWORD;
if (!DEMO_PASSWORD) {
  console.error("Задайте DEMO_PASSWORD: пароль для демо-тренеров");
  process.exit(1);
}
const DAY_MS = 24 * 60 * 60 * 1000;

const COACHES = [
  {
    email: "demo.kovalev@fitnes.local",
    first_name: "Артём",
    last_name: "Ковалёв",
    headline: "Набор мышечной массы и сила: базовые упражнения, понятный план",
    bio: "8 лет в тренажёрном зале и 5 лет веду клиентов. Строю программу вокруг базовых упражнений, слежу за техникой по видео и меняю нагрузку каждую неделю по вашим отметкам.",
    experience_years: 8,
    city: "Минск",
    work_format: "hybrid",
    client_limit: 12,
    specs: ["muscle_gain", "strength"],
    offers: [
      { title: "Программа тренировок", price_cents: 5000, includes_chat: false, includes_nutrition: false, sessions_per_week: 3 },
      { title: "Тренировки, питание и чат", price_cents: 9000, includes_chat: true, includes_nutrition: true, sessions_per_week: 4 },
    ],
  },
  {
    email: "demo.lis@fitnes.local",
    first_name: "Марина",
    last_name: "Лис",
    headline: "Снижение веса без срывов: тренировки дома и рацион без запретов",
    bio: "Помогаю снизить вес тем, у кого мало времени: 3 тренировки по 40 минут дома и простой рацион из обычных продуктов. Каждую неделю смотрю ваши замеры и поправляю план.",
    experience_years: 5,
    city: "Брест",
    work_format: "online",
    client_limit: 15,
    specs: ["weight_loss", "home_workouts", "beginners"],
    offers: [
      { title: "Онлайн-сопровождение", price_cents: 4000, includes_chat: true, includes_nutrition: false, sessions_per_week: 3 },
      { title: "Сопровождение с питанием", price_cents: 6500, includes_chat: true, includes_nutrition: true, sessions_per_week: 3 },
    ],
  },
  {
    email: "demo.sapega@fitnes.local",
    first_name: "Игорь",
    last_name: "Сапега",
    headline: "Бег и выносливость: от первой пятёрки до полумарафона",
    bio: "Тренирую бегунов-любителей. Составляю план по пульсовым зонам, добавляю силовую работу и упражнения на мобильность, чтобы обойтись без травм.",
    experience_years: 10,
    city: "Гродно",
    work_format: "online",
    client_limit: 8,
    specs: ["endurance", "mobility"],
    offers: [
      { title: "План к старту", price_cents: 3500, includes_chat: false, includes_nutrition: false, sessions_per_week: 4 },
    ],
  },
];

async function main() {
  const coachRole = await prisma.roles.findUnique({ where: { code: "COACH" } });
  if (!coachRole) throw new Error("Нет роли COACH — сначала примените миграции");
  const plan = await prisma.platform_plans.findFirst({ where: { code: "listing_basic" } });
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const now = new Date();

  for (const c of COACHES) {
    let user = await prisma.users.findUnique({ where: { email: c.email } });
    if (!user) {
      user = await prisma.users.create({
        data: { email: c.email, password_hash: passwordHash, first_name: c.first_name, last_name: c.last_name },
      });
    }
    await prisma.user_roles.upsert({
      where: { user_id_role_id: { user_id: user.id, role_id: coachRole.id } },
      update: {},
      create: { user_id: user.id, role_id: coachRole.id },
    });

    const profile = {
      headline: c.headline,
      bio: c.bio,
      experience_years: c.experience_years,
      city: c.city,
      work_format: c.work_format,
      client_limit: c.client_limit,
      moderation_status: "approved",
      submitted_at: now,
      moderated_at: now,
    };
    await prisma.coach_profiles.upsert({
      where: { user_id: user.id },
      update: profile,
      create: { user_id: user.id, ...profile },
    });

    const specs = await prisma.specializations.findMany({ where: { code: { in: c.specs } } });
    await prisma.coach_specializations.deleteMany({ where: { coach_id: user.id } });
    await prisma.coach_specializations.createMany({
      data: specs.map((s) => ({ coach_id: user.id, specialization_id: s.id })),
    });

    const current = await prisma.coach_platform_subscriptions.findFirst({
      where: { coach_id: user.id, status: { in: ["active", "past_due"] } },
    });
    if (!current && plan) {
      await prisma.coach_platform_subscriptions.create({
        data: {
          coach_id: user.id,
          plan_id: plan.id,
          status: "active",
          current_period_start: now,
          current_period_end: new Date(now.getTime() + 30 * DAY_MS),
        },
      });
    }

    const hasOffers = await prisma.coach_offers.count({ where: { coach_id: user.id } });
    if (!hasOffers) {
      await prisma.coach_offers.createMany({
        data: c.offers.map((o, i) => ({ ...o, coach_id: user.id, sort_order: i })),
      });
    }
    console.log(`${c.first_name} ${c.last_name} (${c.email}): в каталоге`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
