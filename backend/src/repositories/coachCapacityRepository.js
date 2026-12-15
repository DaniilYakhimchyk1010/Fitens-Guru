const { prisma, toId } = require("../db/prisma");

/** Лимит, если у тренера ещё нет строки coach_profiles (совпадает с DEFAULT в БД). */
const DEFAULT_CLIENT_LIMIT = 10;

async function countClients(db, coachId) {
  return db.coach_clients.count({ where: { coach_id: toId(coachId) } });
}

/** Лимит и число текущих клиентов тренера. */
async function getCapacity(coachId) {
  const [profile, activeClients] = await Promise.all([
    prisma.coach_profiles.findUnique({
      where: { user_id: toId(coachId) },
      select: { client_limit: true },
    }),
    countClients(prisma, coachId),
  ]);
  return { limit: profile?.client_limit ?? DEFAULT_CLIENT_LIMIT, activeClients };
}

/** Тренер меняет лимит. Возвращает false, если карточки тренера нет. */
async function setClientLimit(coachId, limit) {
  const { count } = await prisma.coach_profiles.updateMany({
    where: { user_id: toId(coachId) },
    data: { client_limit: limit },
  });
  return count > 0;
}

/**
 * Назначает клиента тренеру, только если у тренера есть свободное место.
 * Строка coach_profiles блокируется (FOR UPDATE) до конца транзакции, поэтому два
 * одновременных назначения не превысят лимит. Повторное назначение того же клиента
 * тому же тренеру места не занимает.
 *
 * @returns {{ assigned: boolean, alreadyAssigned?: boolean, limit: number, activeClients: number }}
 */
async function assignWithinLimit(coachId, clientId) {
  const coach = toId(coachId);
  const client = toId(clientId);
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT client_limit FROM coach_profiles WHERE user_id = ${coach} FOR UPDATE
    `;
    const limit = locked[0]?.client_limit ?? DEFAULT_CLIENT_LIMIT;

    const existing = await tx.coach_clients.findUnique({
      where: { client_id: client },
      select: { coach_id: true },
    });
    const activeClients = await countClients(tx, coach);
    if (existing && existing.coach_id === coach) {
      return { assigned: true, alreadyAssigned: true, limit, activeClients };
    }
    if (activeClients >= limit) {
      return { assigned: false, limit, activeClients };
    }

    // Один тренер на клиента (PK = client_id): назначение переносит клиента от прежнего тренера.
    await tx.coach_clients.upsert({
      where: { client_id: client },
      create: { coach_id: coach, client_id: client },
      update: { coach_id: coach, assigned_at: new Date() },
    });
    return { assigned: true, limit, activeClients: activeClients + 1 };
  });
}

module.exports = {
  DEFAULT_CLIENT_LIMIT,
  getCapacity,
  setClientLimit,
  assignWithinLimit,
};
