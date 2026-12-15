const pool = require("../db/pool");

async function getTokensByUserId(userId) {
  const result = await pool.query(
    `
      SELECT google_calendar_refresh_token AS refresh_token,
             google_calendar_access_token AS access_token,
             google_calendar_token_expiry AS token_expiry,
             google_calendar_id AS calendar_id
      FROM users
      WHERE id = $1
    `,
    [userId]
  );
  return result.rows[0] || null;
}

async function saveTokens(userId, { refreshToken, accessToken, expiry, calendarId }) {
  const result = await pool.query(
    `
      UPDATE users
      SET google_calendar_refresh_token = COALESCE($2, google_calendar_refresh_token),
          google_calendar_access_token = $3,
          google_calendar_token_expiry = $4,
          google_calendar_id = COALESCE($5, google_calendar_id),
          updated_at = NOW()
      WHERE id = $1
      RETURNING id
    `,
    [
      userId,
      refreshToken || null,
      accessToken || null,
      expiry || null,
      calendarId || null,
    ]
  );
  return Boolean(result.rows[0]);
}

async function clearTokens(userId) {
  const result = await pool.query(
    `
      UPDATE users
      SET google_calendar_refresh_token = NULL,
          google_calendar_access_token = NULL,
          google_calendar_token_expiry = NULL,
          google_calendar_id = NULL,
          updated_at = NOW()
      WHERE id = $1
      RETURNING id
    `,
    [userId]
  );
  return Boolean(result.rows[0]);
}

async function clearAllCalendarTokens() {
  await pool.query(
    `
      UPDATE users
      SET google_calendar_refresh_token = NULL,
          google_calendar_access_token = NULL,
          google_calendar_token_expiry = NULL,
          google_calendar_id = NULL,
          updated_at = NOW()
      WHERE google_calendar_refresh_token IS NOT NULL
         OR google_calendar_access_token IS NOT NULL
    `
  );
}

module.exports = {
  getTokensByUserId,
  saveTokens,
  clearTokens,
  clearAllCalendarTokens,
};
