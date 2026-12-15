const pool = require("../db/pool");

const FIELDS = "id, coach_id, client_id, sender_id, body, created_at, read_at, media_kind, media_width, media_height";
const ACTIVE_CHAT = "status IN ('active', 'paused') AND includes_chat_snapshot";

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
  const mine = side === "coach" ? "coach_id" : "client_id";
  const { rows } = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE sender_id <> $1 AND read_at IS NULL)::int AS n, COUNT(*) > 0 AS has_messages
     FROM coach_messages WHERE ${mine} = $1`,
    [userId]
  );
  return { count: rows[0].n, hasMessages: rows[0].has_messages };
}

/** Есть ли переписка и можно ли сейчас писать. */
async function getPairState(coachId, clientId) {
  const { rows } = await pool.query(
    `
      SELECT EXISTS (SELECT 1 FROM coach_messages WHERE coach_id = $1 AND client_id = $2) AS has_messages,
             EXISTS (SELECT 1 FROM coach_engagements WHERE coach_id = $1 AND client_id = $2 AND ${ACTIVE_CHAT}) AS can_write
    `,
    [coachId, clientId]
  );
  return rows[0];
}

/** Последние сообщения; before — более старые, after — новее указанного. Всегда по возрастанию. */
async function listMessages(coachId, clientId, { before = null, after = null, limit }) {
  if (after != null) {
    const { rows } = await pool.query(
      `SELECT ${FIELDS} FROM coach_messages
       WHERE coach_id = $1 AND client_id = $2 AND id > $3 ORDER BY id LIMIT $4`,
      [coachId, clientId, after, limit]
    );
    return rows;
  }
  const { rows } = await pool.query(
    `SELECT ${FIELDS} FROM coach_messages
     WHERE coach_id = $1 AND client_id = $2 AND ($3::bigint IS NULL OR id < $3) ORDER BY id DESC LIMIT $4`,
    [coachId, clientId, before, limit]
  );
  return rows.reverse();
}

/** До какого своего сообщения собеседник дочитал. */
async function getPeerReadId(coachId, clientId, userId) {
  const { rows } = await pool.query(
    `SELECT MAX(id) AS id FROM coach_messages
     WHERE coach_id = $1 AND client_id = $2 AND sender_id = $3 AND read_at IS NOT NULL`,
    [coachId, clientId, userId]
  );
  return rows[0].id;
}

async function countUnreadInPair(coachId, clientId, readerId) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS n FROM coach_messages
     WHERE coach_id = $1 AND client_id = $2 AND sender_id <> $3 AND read_at IS NULL`,
    [coachId, clientId, readerId]
  );
  return rows[0].n;
}

async function markRead(coachId, clientId, readerId, upTo) {
  await pool.query(
    `UPDATE coach_messages SET read_at = NOW()
     WHERE coach_id = $1 AND client_id = $2 AND sender_id <> $3 AND read_at IS NULL AND id <= $4`,
    [coachId, clientId, readerId, upTo]
  );
}

/** media — { kind, file, width, height } или null. */
async function createMessage({ coachId, clientId, senderId, body, media = null }) {
  const { rows } = await pool.query(
    `INSERT INTO coach_messages (coach_id, client_id, sender_id, body, media_kind, media_file, media_width, media_height)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${FIELDS}`,
    [coachId, clientId, senderId, body, media?.kind ?? null, media?.file ?? null, media?.width ?? null, media?.height ?? null]
  );
  return rows[0];
}

async function getMedia(messageId) {
  const { rows } = await pool.query(
    "SELECT coach_id, client_id, media_file FROM coach_messages WHERE id = $1 AND media_file IS NOT NULL",
    [messageId]
  );
  return rows[0] || null;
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
