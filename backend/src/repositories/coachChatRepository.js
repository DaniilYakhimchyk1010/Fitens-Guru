const pool = require("../db/pool");
const { prisma, toDbDate, toId, toPgRow } = require("../db/prisma");

/** Поля сообщения для списка: имя файла (media_file) наружу не отдаём. */
const MESSAGE_SELECT = {
  id: true,
  coach_id: true,
  client_id: true,
  sender_id: true,
  body: true,
  created_at: true,
  read_at: true,
  media_kind: true,
  media_width: true,
  media_height: true,
  task_title: true,
  task_date: true,
};
const mapMessageRow = (row) => toPgRow(row, ["task_date"]);
const ACTIVE_CHAT = "status IN ('active', 'paused') AND includes_chat_snapshot";

const pairWhere = (coachId, clientId) => ({ coach_id: toId(coachId), client_id: toId(clientId) });

/** Диалоги пользователя: с кем переписывался и с кем чат открыт сейчас. side — "coach" или "client". */
async function listDialogs(userId, side) {
  const mine = side === "coach" ? "coach_id" : "client_id";
  const peer = side === "coach" ? "client_id" : "coach_id";
  const { rows } = await pool.query(
    `
      SELECT p.coach_id, p.client_id, u.id AS peer_id, u.first_name, u.last_name, u.email,
             ${side === "client" ? "cp.photo_url" : "NULL"} AS photo_url,
             m.id AS last_id, m.body AS last_body, m.media_kind AS last_media_kind, m.sender_id AS last_sender_id, m.created_at AS last_at,
             (SELECT COUNT(*)::int FROM coach_messages x
               WHERE x.coach_id = p.coach_id AND x.client_id = p.client_id AND x.sender_id <> $1 AND x.read_at IS NULL) AS unread,
             EXISTS (SELECT 1 FROM coach_engagements e
               WHERE e.coach_id = p.coach_id AND e.client_id = p.client_id AND ${ACTIVE_CHAT}) AS can_write
      FROM (
        SELECT coach_id, client_id FROM coach_messages WHERE ${mine} = $1
        UNION
        SELECT coach_id, client_id FROM coach_engagements WHERE ${mine} = $1 AND ${ACTIVE_CHAT}
      ) p
      JOIN users u ON u.id = p.${peer}
      LEFT JOIN coach_profiles cp ON cp.user_id = p.coach_id
      LEFT JOIN LATERAL (
        SELECT id, body, media_kind, sender_id, created_at FROM coach_messages
        WHERE coach_id = p.coach_id AND client_id = p.client_id
        ORDER BY id DESC LIMIT 1
      ) m ON TRUE
      ORDER BY m.id DESC NULLS LAST, u.first_name
    `,
    [userId]
  );
  return rows;
}

async function countUnread(userId, side) {
  const id = toId(userId);
  const mine = side === "coach" ? { coach_id: id } : { client_id: id };
  const [count, any] = await Promise.all([
    prisma.coach_messages.count({ where: { ...mine, sender_id: { not: id }, read_at: null } }),
    prisma.coach_messages.findFirst({ where: mine, select: { id: true } }),
  ]);
  return { count, hasMessages: Boolean(any) };
}

/** Есть ли переписка и можно ли сейчас писать. */
async function getPairState(coachId, clientId) {
  const pair = pairWhere(coachId, clientId);
  const [message, engagement] = await Promise.all([
    prisma.coach_messages.findFirst({ where: pair, select: { id: true } }),
    prisma.coach_engagements.findFirst({
      where: { ...pair, status: { in: ["active", "paused"] }, includes_chat_snapshot: true },
      select: { id: true },
    }),
  ]);
  return { has_messages: Boolean(message), can_write: Boolean(engagement) };
}

/** Последние сообщения; before — более старые, after — новее указанного. Всегда по возрастанию. */
async function listMessages(coachId, clientId, { before = null, after = null, limit }) {
  const id = after != null ? { gt: toId(after) } : before != null ? { lt: toId(before) } : undefined;
  const rows = await prisma.coach_messages.findMany({
    where: { ...pairWhere(coachId, clientId), id },
    orderBy: { id: after != null ? "asc" : "desc" },
    take: limit,
    select: MESSAGE_SELECT,
  });
  if (after == null) rows.reverse();
  return rows.map(mapMessageRow);
}

/** До какого своего сообщения собеседник дочитал. */
async function getPeerReadId(coachId, clientId, userId) {
  const row = await prisma.coach_messages.findFirst({
    where: { ...pairWhere(coachId, clientId), sender_id: toId(userId), read_at: { not: null } },
    orderBy: { id: "desc" },
    select: { id: true },
  });
  return row ? String(row.id) : null;
}

async function countUnreadInPair(coachId, clientId, readerId) {
  return prisma.coach_messages.count({
    where: { ...pairWhere(coachId, clientId), sender_id: { not: toId(readerId) }, read_at: null },
  });
}

async function markRead(coachId, clientId, readerId, upTo) {
  await prisma.coach_messages.updateMany({
    where: {
      ...pairWhere(coachId, clientId),
      sender_id: { not: toId(readerId) },
      read_at: null,
      id: { lte: toId(upTo) },
    },
    data: { read_at: new Date() },
  });
}

/** media — { kind, file, width, height } или null; task — { title, date } комментария к упражнению или null. */
async function createMessage({ coachId, clientId, senderId, body, media = null, task = null }) {
  const row = await prisma.coach_messages.create({
    data: {
      ...pairWhere(coachId, clientId),
      sender_id: toId(senderId),
      body,
      media_kind: media?.kind ?? null,
      media_file: media?.file ?? null,
      media_width: media?.width ?? null,
      media_height: media?.height ?? null,
      task_title: task?.title ?? null,
      task_date: toDbDate(task?.date ?? null),
    },
    select: MESSAGE_SELECT,
  });
  return mapMessageRow(row);
}

async function getMedia(messageId) {
  const row = await prisma.coach_messages.findFirst({
    where: { id: toId(messageId), media_file: { not: null } },
    select: { coach_id: true, client_id: true, media_file: true },
  });
  return toPgRow(row);
}

module.exports = {
  listDialogs,
  countUnread,
  getPairState,
  listMessages,
  getPeerReadId,
  countUnreadInPair,
  markRead,
  createMessage,
  getMedia,
};
