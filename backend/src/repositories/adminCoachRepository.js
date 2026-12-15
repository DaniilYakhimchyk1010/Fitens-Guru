const pool = require("../db/pool");

async function listClientsForCoach(coachId) {
  const { rows } = await pool.query(
    `
      SELECT
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        cc.assigned_at,
        (
          SELECT COUNT(*)::int
          FROM coach_messages m
          WHERE m.coach_id = cc.coach_id AND m.client_id = cc.client_id
        ) AS message_count,
        (
          SELECT MAX(m.created_at)
          FROM coach_messages m
          WHERE m.coach_id = cc.coach_id AND m.client_id = cc.client_id
        ) AS last_message_at
      FROM coach_clients cc
      JOIN users u ON u.id = cc.client_id
      WHERE cc.coach_id = $1
      ORDER BY cc.assigned_at DESC NULLS LAST, u.id ASC
    `,
    [coachId]
  );
  return rows;
}

async function listActivityForCoach(coachId, limit = 120) {
  const { rows } = await pool.query(
    `
      (
        SELECT
          'client_assigned' AS kind,
          cc.assigned_at AS occurred_at,
          u.id AS related_user_id,
          TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS related_user_name,
          u.email AS related_user_email,
          NULL::text AS title,
          NULL::text AS detail
        FROM coach_clients cc
        JOIN users u ON u.id = cc.client_id
        WHERE cc.coach_id = $1 AND cc.assigned_at IS NOT NULL
      )
      UNION ALL
      (
        SELECT
          'task_assigned' AS kind,
          t.created_at AS occurred_at,
          u.id AS related_user_id,
          TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS related_user_name,
          u.email AS related_user_email,
          t.title AS title,
          NULL::text AS detail
        FROM client_tasks t
        JOIN coach_clients cc ON cc.client_id = t.client_id AND cc.coach_id = $1
        JOIN users u ON u.id = t.client_id
        WHERE t.created_at IS NOT NULL
      )
      UNION ALL
      (
        SELECT
          'task_comment' AS kind,
          c.created_at AS occurred_at,
          u.id AS related_user_id,
          TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS related_user_name,
          u.email AS related_user_email,
          t.title AS title,
          LEFT(c.comment_text, 280) AS detail
        FROM client_task_comments c
        JOIN client_tasks t ON t.id = c.task_id
        JOIN users u ON u.id = t.client_id
        WHERE c.coach_id = $1
      )
      UNION ALL
      (
        SELECT
          'chat_message' AS kind,
          m.created_at AS occurred_at,
          u.id AS related_user_id,
          TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS related_user_name,
          u.email AS related_user_email,
          NULL::text AS title,
          LEFT(CONCAT_WS(': ', CASE m.media_kind WHEN 'photo' THEN 'Фото' WHEN 'video' THEN 'Видео' END, NULLIF(m.body, '')), 280) AS detail
        FROM coach_messages m
        JOIN users u ON u.id = m.client_id
        WHERE m.coach_id = $1 AND m.sender_id = $1
      )
      UNION ALL
      (
        SELECT
          'note' AS kind,
          COALESCE(n.updated_at, n.created_at) AS occurred_at,
          NULL::bigint AS related_user_id,
          NULL::text AS related_user_name,
          NULL::text AS related_user_email,
          n.title AS title,
          LEFT(n.body, 280) AS detail
        FROM coach_notes n
        WHERE n.coach_id = $1
      )
      UNION ALL
      (
        SELECT
          'program' AS kind,
          p.created_at AS occurred_at,
          u.id AS related_user_id,
          TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS related_user_name,
          u.email AS related_user_email,
          p.name AS title,
          p.status AS detail
        FROM client_programs p
        JOIN users u ON u.id = p.client_id
        WHERE p.coach_id = $1
      )
      ORDER BY occurred_at DESC NULLS LAST
      LIMIT $2
    `,
    [coachId, limit]
  );
  return rows;
}

/** Последние сообщения пары по возрастанию. */
async function listMessagesForPair(coachId, clientId, limit = 300) {
  const { rows } = await pool.query(
    `
      SELECT
        m.id,
        m.coach_id,
        m.client_id,
        m.sender_id,
        m.body,
        m.media_kind,
        m.media_width,
        m.media_height,
        m.created_at,
        TRIM(CONCAT(COALESCE(su.first_name, ''), ' ', COALESCE(su.last_name, ''))) AS sender_name,
        su.email AS sender_email
      FROM coach_messages m
      JOIN users su ON su.id = m.sender_id
      WHERE m.coach_id = $1 AND m.client_id = $2
      ORDER BY m.id DESC
      LIMIT $3
    `,
    [coachId, clientId, limit]
  );
  return rows.reverse();
}

module.exports = {
  listClientsForCoach,
  listActivityForCoach,
  listMessagesForPair,
};
