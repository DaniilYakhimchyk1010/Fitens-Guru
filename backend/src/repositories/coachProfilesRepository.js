const { prisma, toId, toPgRow } = require("../db/prisma");

const IS_COACH = { user_roles: { some: { role: { code: "COACH" } } } };

const COACH_SELECT = {
  id: true,
  email: true,
  first_name: true,
  last_name: true,
  is_active: true,
  coach_profile: {
    select: {
      photo_url: true,
      achievements: true,
      age_years: true,
      updated_at: true,
      moderation_status: true,
    },
  },
};

function mapCoach({ id, coach_profile: profile, ...user }) {
  return toPgRow({
    user_id: id,
    ...user,
    photo_url: profile?.photo_url ?? null,
    achievements: profile?.achievements ?? "",
    age_years: profile?.age_years ?? null,
    updated_at: profile?.updated_at ?? null,
    moderation_status: profile?.moderation_status ?? null,
  });
}

/**
 * Все активные тренеры для администратора: сначала те, кто принимает клиентов,
 * затем по приоритету тарифа размещения и по фамилии.
 */
async function listCoaches() {
  const users = await prisma.users.findMany({
    where: { is_active: true, ...IS_COACH },
    select: {
      ...COACH_SELECT,
      coach_profile: {
        select: {
          ...COACH_SELECT.coach_profile.select,
          client_limit: true,
          subscriptions: {
            where: { status: "active", current_period_end: { gt: new Date() } },
            select: { plan: { select: { has_badge: true, catalog_priority: true } } },
            take: 1,
          },
        },
      },
      _count: { select: { client_links: true } },
    },
    orderBy: [{ last_name: "asc" }, { first_name: "asc" }, { id: "asc" }],
  });

  const rows = users.map(({ _count, ...user }) => {
    const plan = user.coach_profile?.subscriptions[0]?.plan;
    return {
      ...mapCoach(user),
      is_listed: user.coach_profile?.moderation_status === "approved" && Boolean(plan),
      has_badge: Boolean(plan?.has_badge),
      catalog_priority: plan?.catalog_priority ?? -1,
      client_limit: user.coach_profile?.client_limit ?? 10,
      active_clients: _count.client_links,
    };
  });
  // Сортировка устойчива: внутри групп остаётся порядок по фамилии из базы.
  const isBusy = (row) => Number(row.active_clients >= row.client_limit);
  return rows.sort((a, b) => isBusy(a) - isBusy(b) || b.catalog_priority - a.catalog_priority);
}

async function getCoachProfile(userId) {
  const user = await prisma.users.findFirst({ where: { id: toId(userId), ...IS_COACH }, select: COACH_SELECT });
  return user ? mapCoach(user) : null;
}

/** Имя хранится в users, остальное — в coach_profiles: сохраняем вместе. */
async function updateCoachProfile(userId, { firstName, lastName, photoUrl, achievements, ageYears }) {
  const id = toId(userId);
  const now = new Date();
  const profile = { photo_url: photoUrl ?? undefined, achievements, age_years: ageYears, updated_at: now };
  await prisma.$transaction([
    prisma.users.update({ where: { id }, data: { first_name: firstName, last_name: lastName, updated_at: now } }),
    prisma.coach_profiles.upsert({ where: { user_id: id }, create: { user_id: id, ...profile }, update: profile }),
  ]);
}

async function ensureCoachProfileRow(userId) {
  await prisma.coach_profiles.createMany({ data: [{ user_id: toId(userId) }], skipDuplicates: true });
}

module.exports = {
  listCoaches,
  getCoachProfile,
  updateCoachProfile,
  ensureCoachProfileRow,
};
