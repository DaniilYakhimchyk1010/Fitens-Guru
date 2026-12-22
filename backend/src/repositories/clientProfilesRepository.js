const { prisma, toId, toPgRow } = require("../db/prisma");

const PROFILE_SELECT = {
  photo_url: true,
  training_goal: true,
  height_cm: true,
  weight_kg: true,
  notes: true,
  updated_at: true,
};
const EMPTY_PROFILE = Object.fromEntries(Object.keys(PROFILE_SELECT).map((key) => [key, null]));

async function getClientProfile(userId) {
  const user = await prisma.users.findUnique({
    where: { id: toId(userId) },
    select: {
      id: true,
      email: true,
      first_name: true,
      last_name: true,
      birth_date: true,
      gender: true,
      client_profile: { select: PROFILE_SELECT },
    },
  });
  if (!user) return null;
  const { id, client_profile: profile, ...rest } = user;
  return toPgRow({ user_id: id, ...rest, ...(profile || EMPTY_PROFILE) }, ["birth_date"]);
}

/** Рост и вес профиля обновляет журнал замеров (metricsRepository.createClientMetric). */
async function upsertClientProfile(userId, { photoUrl, trainingGoal }) {
  const id = toId(userId);
  const data = {
    photo_url: photoUrl ?? undefined,
    training_goal: trainingGoal != null ? String(trainingGoal) : "",
    updated_at: new Date(),
  };
  const row = await prisma.client_profiles.upsert({
    where: { user_id: id },
    create: { user_id: id, ...data },
    update: data,
    select: { user_id: true, ...PROFILE_SELECT },
  });
  return toPgRow(row);
}

module.exports = {
  getClientProfile,
  upsertClientProfile,
};
