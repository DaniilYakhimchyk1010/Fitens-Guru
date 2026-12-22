const { prisma, toId, toPgRow } = require("../db/prisma");

async function insertNotification(userId, body) {
  return toPgRow(await prisma.user_notifications.create({ data: { user_id: toId(userId), body } }));
}

async function listRecentForUser(userId, limit = 50) {
  const rows = await prisma.user_notifications.findMany({
    where: { user_id: toId(userId) },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit,
  });
  return rows.map((row) => toPgRow(row));
}

async function countUnreadForUser(userId) {
  return prisma.user_notifications.count({ where: { user_id: toId(userId), read_at: null } });
}

async function markAllReadForUser(userId) {
  await prisma.user_notifications.updateMany({
    where: { user_id: toId(userId), read_at: null },
    data: { read_at: new Date() },
  });
}

module.exports = {
  insertNotification,
  listRecentForUser,
  countUnreadForUser,
  markAllReadForUser,
};
