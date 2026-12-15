/**
 * Демо-данные каталога для локальной разработки (НЕ для production):
 * заполняет пустые поля карточек одобренных тренеров, выдаёт им размещение на 30 дней
 * (как будто оплачено через учебную кассу) и создаёт по два тарифа, если тарифов нет.
 *
 *   node scripts/seed-catalog-demo.js
 *
 * Отзывы скрипт не создаёт: их оставляют клиенты через приложение (только по реальному
 * сотрудничеству), иначе это были бы те самые «фальшивые 4.9 ★».
 */
const { prisma } = require("../src/db/prisma");

const DEMO = [
  {
    headline: "Силовые тренировки и снижение веса без жёстких диет",
    bio: "Работаю с новичками и теми, кто возвращается после перерыва. Составляю план на неделю, разбираю технику по видео и корректирую нагрузку по вашим отметкам.",
    experience_years: 6,
    city: "Минск",
    work_format: "hybrid",
    specs: ["weight_loss", "strength", "beginners"],
    offers: [
      { title: "План тренировок", price_cents: 4500, includes_chat: false, includes_nutrition: false, sessions_per_week: 3 },
      { title: "Тренировки и питание", price_cents: 8000, includes_chat: true, includes_nutrition: true, sessions_per_week: 4 },
    ],
  },
  {
    headline: "Функциональный тренинг и мобильность для офисных сотрудников",
    bio: "Помогаю убрать боли в спине и шее, выстроить привычку двигаться и подготовиться к первому полумарафону. Занятия онлайн, план под ваш график.",
    experience_years: 3,
    city: "Гродно",
    work_format: "online",
    specs: ["functional", "mobility", "endurance"],
    offers: [
      { title: "Онлайн-сопровождение", price_cents: 3500, includes_chat: true, includes_nutrition: false, sessions_per_week: 3 },
    ],
  },
];

async function main() {
  const coaches = await prisma.coach_profiles.findMany({
    where: { moderation_status: "approved" },
    orderBy: { user_id: "asc" },
  });
  const plan = await prisma.platform_plans.findFirst({ where: { code: "listing_basic" } });
  const now = new Date();
  for (const [i, coach] of coaches.entries()) {
    const demo = DEMO[i % DEMO.length];
    await prisma.coach_profiles.update({
      where: { user_id: coach.user_id },
      data: {
        headline: coach.headline || demo.headline,
        bio: coach.bio || demo.bio,
        experience_years: coach.experience_years ?? demo.experience_years,
        city: coach.city || demo.city,
        work_format: coach.headline ? coach.work_format : demo.work_format,
      },
    });
    const hasSpecs = await prisma.coach_specializations.count({ where: { coach_id: coach.user_id } });
    if (!hasSpecs) {
      const specs = await prisma.specializations.findMany({ where: { code: { in: demo.specs } } });
      await prisma.coach_specializations.createMany({
        data: specs.map((s) => ({ coach_id: coach.user_id, specialization_id: s.id })),
      });
    }
    const current = await prisma.coach_platform_subscriptions.findFirst({
      where: { coach_id: coach.user_id, status: { in: ["active", "past_due"] } },
    });
    if (!current && plan) {
      await prisma.coach_platform_subscriptions.create({
        data: {
          coach_id: coach.user_id,
          plan_id: plan.id,
          status: "active",
          current_period_start: now,
          current_period_end: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
      });
    }
    const hasOffers = await prisma.coach_offers.count({ where: { coach_id: coach.user_id } });
    if (!hasOffers) {
      await prisma.coach_offers.createMany({
        data: demo.offers.map((o, idx) => ({ ...o, coach_id: coach.user_id, sort_order: idx })),
      });
    }
    console.log(`Тренер ${coach.user_id}: карточка, размещение и тарифы готовы`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
