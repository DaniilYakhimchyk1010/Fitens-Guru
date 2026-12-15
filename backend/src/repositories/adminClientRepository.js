const pool = require("../db/pool");

async function getClientUserRow(clientId) {
  const { rows } = await pool.query(
    `
      SELECT
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.birth_date,
        u.gender,
        u.phone,
        u.is_active,
        u.created_at,
        cp.photo_url,
        cp.training_goal,
        cp.height_cm,
        cp.weight_kg,
        cp.body_fat_pct,
        cp.health_constraints,
        cp.notes AS profile_notes,
        cp.updated_at AS profile_updated_at,
        cc.coach_id,
        cc.assigned_at AS coach_assigned_at,
        cu.email AS coach_email,
        cu.first_name AS coach_first_name,
        cu.last_name AS coach_last_name,
        (
          SELECT COUNT(*)::int
          FROM coach_messages m
          WHERE m.client_id = u.id
            AND (cc.coach_id IS NULL OR m.coach_id = cc.coach_id)
        ) AS message_count,
        (
          SELECT MAX(m.created_at)
          FROM coach_messages m
          WHERE m.client_id = u.id
            AND (cc.coach_id IS NULL OR m.coach_id = cc.coach_id)
        ) AS last_message_at
      FROM users u
      LEFT JOIN client_profiles cp ON cp.user_id = u.id
      LEFT JOIN coach_clients cc ON cc.client_id = u.id
      LEFT JOIN users cu ON cu.id = cc.coach_id
      WHERE u.id = $1
      LIMIT 1
    `,
    [clientId]
  );
  return rows[0] || null;
}

module.exports = {
  getClientUserRow,
};
