const pool = require("../db/pool");

/**
 * Публичный каталог тренеров: одобренная карточка + оплаченное размещение (подписка активна
 * и период не закончился). Сначала тренеры с тарифом выше по приоритету (продвижение).
 * Администратор видит всех; тренер дополнительно видит себя.
 */
async function listCoachProfiles({ includeUnapproved = false, includeUserId = null } = {}) {
  const query = `
    SELECT
      u.id AS user_id,
      u.email,
      u.first_name,
      u.last_name,
      u.is_active,
      cp.photo_url,
      COALESCE(cp.achievements, '') AS achievements,
      cp.age_years,
      cp.updated_at,
      cp.moderation_status,
      (cp.moderation_status = 'approved' AND sub.id IS NOT NULL) AS is_listed,
      COALESCE(pp.has_badge, FALSE) AS has_badge,
      sub.current_period_end AS listed_until,
      COALESCE(cp.client_limit, 10) AS client_limit,
      COALESCE(cc.active_clients, 0) AS active_clients
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id AND r.code = 'COACH'
    LEFT JOIN coach_profiles cp ON cp.user_id = u.id
    LEFT JOIN coach_platform_subscriptions sub
      ON sub.coach_id = u.id
     AND sub.status = 'active'
     AND sub.current_period_end > NOW()
    LEFT JOIN platform_plans pp ON pp.id = sub.plan_id
    LEFT JOIN (
      SELECT coach_id, COUNT(*)::int AS active_clients FROM coach_clients GROUP BY coach_id
    ) cc ON cc.coach_id = u.id
    WHERE u.is_active = TRUE
      AND (
        (cp.moderation_status = 'approved' AND sub.id IS NOT NULL)
        OR $1::boolean
        OR u.id = $2::bigint
      )
    -- Сначала те, кто принимает клиентов; занятые — в конце, но остаются видны.
    ORDER BY (COALESCE(cc.active_clients, 0) >= COALESCE(cp.client_limit, 10)) ASC,
             COALESCE(pp.catalog_priority, -1) DESC, u.last_name ASC, u.first_name ASC, u.id ASC
  `;
  const { rows } = await pool.query(query, [includeUnapproved, includeUserId]);
  return rows;
}

async function getCoachProfile(userId) {
  const query = `
    SELECT
      u.id AS user_id,
      u.email,
      u.first_name,
      u.last_name,
      u.is_active,
      cp.photo_url,
      COALESCE(cp.achievements, '') AS achievements,
      cp.age_years,
      cp.updated_at,
      cp.moderation_status
    FROM users u
    JOIN user_roles ur ON ur.user_id = u.id
    JOIN roles r ON r.id = ur.role_id AND r.code = 'COACH'
    LEFT JOIN coach_profiles cp ON cp.user_id = u.id
    WHERE u.id = $1
    LIMIT 1
  `;
  const { rows } = await pool.query(query, [userId]);
  return rows[0] || null;
}

async function upsertCoachProfile(userId, { photoUrl, achievements, ageYears }) {
  const query = `
    INSERT INTO coach_profiles (user_id, photo_url, achievements, age_years, updated_at)
    VALUES ($1, $2, $3, $4, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      photo_url = COALESCE(EXCLUDED.photo_url, coach_profiles.photo_url),
      achievements = EXCLUDED.achievements,
      age_years = EXCLUDED.age_years,
      updated_at = NOW()
    RETURNING user_id, photo_url, achievements, age_years, updated_at
  `;
  const { rows } = await pool.query(query, [
    userId,
    photoUrl !== undefined ? photoUrl : null,
    achievements != null ? String(achievements) : "",
    ageYears != null ? ageYears : null,
  ]);
  return rows[0] || null;
}

async function updateCoachName(userId, firstName, lastName) {
  const query = `
    UPDATE users
    SET first_name = $2,
        last_name = $3,
        updated_at = NOW()
    WHERE id = $1
    RETURNING id, first_name, last_name
  `;
  const { rows } = await pool.query(query, [userId, firstName, lastName]);
  return rows[0] || null;
}

async function ensureCoachProfileRow(userId) {
  await pool.query(
    `
      INSERT INTO coach_profiles (user_id)
      VALUES ($1)
      ON CONFLICT (user_id) DO NOTHING
    `,
    [userId]
  );
}

async function userHasRole(userId, roleCode) {
  const { rows } = await pool.query(
    `
      SELECT 1
      FROM user_roles ur
      JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1 AND r.code = $2
      LIMIT 1
    `,
    [userId, roleCode]
  );
  return Boolean(rows[0]);
}

module.exports = {
  listCoachProfiles,
  getCoachProfile,
  upsertCoachProfile,
  updateCoachName,
  ensureCoachProfileRow,
  userHasRole,
};
