const pool = require("../db/pool");

async function getClientProfile(userId) {
  const query = `
    SELECT
      u.id AS user_id,
      u.email,
      u.first_name,
      u.last_name,
      u.birth_date,
      u.gender,
      cp.photo_url,
      cp.training_goal,
      cp.height_cm,
      cp.weight_kg,
      cp.notes,
      cp.updated_at
    FROM users u
    LEFT JOIN client_profiles cp ON cp.user_id = u.id
    WHERE u.id = $1
    LIMIT 1
  `;
  const { rows } = await pool.query(query, [userId]);
  return rows[0] || null;
}

async function ensureClientProfileRow(userId) {
  await pool.query(
    `
      INSERT INTO client_profiles (user_id)
      VALUES ($1)
      ON CONFLICT (user_id) DO NOTHING
    `,
    [userId]
  );
}

async function upsertClientProfile(userId, { photoUrl, trainingGoal, heightCm, weightKg }) {
  await ensureClientProfileRow(userId);
  const query = `
    UPDATE client_profiles
    SET
      photo_url = COALESCE($2, photo_url),
      training_goal = $3,
      height_cm = COALESCE($4, height_cm),
      weight_kg = COALESCE($5, weight_kg),
      updated_at = NOW()
    WHERE user_id = $1
    RETURNING user_id, photo_url, training_goal, height_cm, weight_kg, notes, updated_at
  `;
  const { rows } = await pool.query(query, [
    userId,
    photoUrl !== undefined ? photoUrl : null,
    trainingGoal != null ? String(trainingGoal) : "",
    heightCm !== undefined && heightCm !== null ? heightCm : null,
    weightKg !== undefined && weightKg !== null ? weightKg : null,
  ]);
  return rows[0] || null;
}

module.exports = {
  getClientProfile,
  ensureClientProfileRow,
  upsertClientProfile,
};
