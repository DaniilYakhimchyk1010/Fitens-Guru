const { prisma, toId, toPgRow } = require("../db/prisma");

// Назначение клиента — coachCapacityRepository.assignWithinLimit (учитывает лимит тренера).

async function getCoachClients(coachId) {
  const withTraining = await prisma.coach_engagements.findMany({
    where: { coach_id: toId(coachId), status: { in: ["active", "paused"] }, includes_training_snapshot: true },
    select: { client_id: true },
  });
  const trainingIds = new Set(withTraining.map((e) => e.client_id));
  const links = await prisma.coach_clients.findMany({
    where: { coach_id: toId(coachId) },
    orderBy: { assigned_at: "desc" },
    select: {
      assigned_at: true,
      client: {
        select: {
          id: true,
          email: true,
          first_name: true,
          last_name: true,
          birth_date: true,
          gender: true,
          phone: true,
          is_active: true,
          created_at: true,
          client_profile: {
            select: {
              height_cm: true,
              weight_kg: true,
              body_fat_pct: true,
              training_goal: true,
              health_constraints: true,
              notes: true,
            },
          },
        },
      },
    },
  });

  return links.map(({ assigned_at, client }) => {
    const { client_profile: profile, created_at, ...user } = client;
    return toPgRow(
      {
        ...user,
        registered_at: created_at,
        assigned_at,
        // Входят ли тренировки в тариф: без них план составляет сам клиент.
        includes_training: trainingIds.has(client.id),
        height_cm: profile?.height_cm ?? null,
        weight_kg: profile?.weight_kg ?? null,
        body_fat_pct: profile?.body_fat_pct ?? null,
        training_goal: profile?.training_goal ?? null,
        health_constraints: profile?.health_constraints ?? null,
        profile_notes: profile?.notes ?? null,
      },
      ["birth_date"]
    );
  });
}

async function userHasRole(userId, roleCode) {
  const link = await prisma.user_roles.findFirst({
    where: { user_id: toId(userId), role: { code: roleCode } },
    select: { user_id: true },
  });
  return Boolean(link);
}

async function coachHasClient(coachId, clientId) {
  const link = await prisma.coach_clients.findFirst({
    where: { coach_id: toId(coachId), client_id: toId(clientId) },
    select: { client_id: true },
  });
  return Boolean(link);
}

async function listCoachIdsForClient(clientId) {
  const links = await prisma.coach_clients.findMany({
    where: { client_id: toId(clientId) },
    select: { coach_id: true },
  });
  return links.map((r) => Number(r.coach_id)).filter((id) => Number.isFinite(id) && id > 0);
}

module.exports = {
  getCoachClients,
  userHasRole,
  coachHasClient,
  listCoachIdsForClient,
};
