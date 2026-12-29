const { prisma, toId } = require("../db/prisma");

/**
 * Браузер принадлежит одному пользователю: после входа под другим аккаунтом подписка переходит к нему.
 * Строка создаётся заново, чтобы недавно использованный браузер не попал под trim.
 */
async function save(userId, { endpoint, wpKey, auth }) {
  await prisma.$transaction([
    prisma.push_subscriptions.deleteMany({ where: { endpoint } }),
    prisma.push_subscriptions.create({ data: { endpoint, user_id: toId(userId), wp_key: wpKey, auth } }),
  ]);
}

async function remove(userId, endpoint) {
  await prisma.push_subscriptions.deleteMany({ where: { user_id: toId(userId), endpoint } });
}

async function removeById(id) {
  await prisma.push_subscriptions.deleteMany({ where: { id } });
}

/** Оставляет у пользователя не больше keep последних браузеров. */
async function trim(userId, keep) {
  const extra = await prisma.push_subscriptions.findMany({
    where: { user_id: toId(userId) },
    orderBy: { id: "desc" },
    skip: keep,
    select: { id: true },
  });
  if (extra.length) await prisma.push_subscriptions.deleteMany({ where: { id: { in: extra.map((s) => s.id) } } });
}

function listForActiveUser(userId) {
  return prisma.push_subscriptions.findMany({ where: { user_id: toId(userId), user: { is_active: true } } });
}

module.exports = { save, remove, removeById, trim, listForActiveUser };
