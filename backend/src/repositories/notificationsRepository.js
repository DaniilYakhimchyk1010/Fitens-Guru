const pool = require("../db/pool");

async function insertNotification(userId, body) {
  const { rows } = await pool.query(
    `
    INSERT INTO user_notifications (user_id, body)
    VALUES ($1, $2)
    RETURNING id, user_id, body, created_at, read_at
    `,
    [userId, body]
  );
  return rows[0];
}

async function listRecentForUser(userId, limit = 50) {
  const { rows } = await pool.query(
    `
    SELECT id, user_id, body, created_at, read_at
    FROM user_notifications
    WHERE user_id = $1
    ORDER BY created_at DESC, id DESC
    LIMIT $2
    `,
    [userId, limit]
  );
  return rows;
}

async function countUnreadForUser(userId) {
  const { rows } = await pool.query(
    `
    SELECT COUNT(*)::bigint AS cnt
    FROM user_notifications
    WHERE user_id = $1 AND read_at IS NULL
    `,
    [userId]
  );
  return Number(rows[0]?.cnt || 0);
}

async function markAllReadForUser(userId) {
  await pool.query(
    `
    UPDATE user_notifications
    SET read_at = NOW()
    WHERE user_id = $1 AND read_at IS NULL
    `,
    [userId]
  );
}

module.exports = {
  insertNotification,
  listRecentForUser,
  countUnreadForUser,
  markAllReadForUser,
};
