const pool = require("../db/pool");
const { bmiSqlExpression } = require("../utils/bmi");

// Дата строкой: объект Date из pg при переводе в JSON сдвигался на день назад (часовой пояс сервера).
const METRIC_DATE = "to_char(metric_date, 'YYYY-MM-DD') AS metric_date";

const METRIC_COLUMNS = `age_years, height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note`;

/** Последнее известное значение столбца на момент замера m. */
const knownAt = (column) => `(
          SELECT p.${column} FROM progress_metrics p
          WHERE p.client_id = m.client_id AND p.${column} > 0
            AND (p.metric_date, p.id) <= (m.metric_date, m.id)
          ORDER BY p.metric_date DESC, p.id DESC LIMIT 1
        )`;

async function getClientMetrics(clientId) {
  // Вес и рост записывают по отдельности, поэтому для ИМТ недостающее берётся из прошлых замеров,
  // а если роста раньше не было — из профиля.
  const { rows } = await pool.query(
    `
      SELECT m.id, m.client_id, ${METRIC_DATE}, ${METRIC_COLUMNS}, b.bmi
      FROM progress_metrics m
      LEFT JOIN LATERAL (
        SELECT ${bmiSqlExpression} AS bmi
        FROM (
          SELECT ${knownAt("weight_kg")} AS weight_kg,
                 COALESCE(${knownAt("height_cm")},
                   (SELECT cp.height_cm FROM client_profiles cp WHERE cp.user_id = m.client_id)) AS height_cm
          WHERE m.weight_kg IS NOT NULL OR m.height_cm IS NOT NULL
        ) known
      ) b ON TRUE
      WHERE m.client_id = $1
      ORDER BY m.metric_date DESC, m.id DESC
    `,
    [clientId]
  );
  return rows;
}

/**
 * Добавляет замер и в той же транзакции переносит рост и вес в профиль.
 * В профиль попадает последнее по дате значение: замер задним числом его не меняет.
 */
async function createClientMetric(payload) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO client_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [payload.clientId]
    );
    // Блокировка строки профиля: одновременные замеры обновляют его по очереди.
    await client.query(`SELECT 1 FROM client_profiles WHERE user_id = $1 FOR UPDATE`, [payload.clientId]);

    // Без даты замер считается самым свежим, даже если дата на устройстве клиента опережает серверную.
    const { rows } = await client.query(
      `
        INSERT INTO progress_metrics (
          client_id, metric_date, age_years, height_cm, weight_kg, chest_cm, waist_cm, hips_cm, note
        )
        VALUES (
          $1,
          COALESCE($2::date, GREATEST(CURRENT_DATE, (SELECT MAX(metric_date) FROM progress_metrics WHERE client_id = $1))),
          $3, $4, $5, $6, $7, $8, $9
        )
        RETURNING id
      `,
      [
        payload.clientId,
        payload.metricDate || null,
        payload.ageYears || null,
        payload.heightCm || null,
        payload.weightKg || null,
        payload.chestCm || null,
        payload.waistCm || null,
        payload.hipsCm || null,
        payload.note || null,
      ]
    );

    for (const [column, value] of [["height_cm", payload.heightCm], ["weight_kg", payload.weightKg]]) {
      if (!value) continue;
      await client.query(
        `
          UPDATE client_profiles
          SET updated_at = NOW(), ${column} = (
            SELECT ${column} FROM progress_metrics
            WHERE client_id = $1 AND ${column} IS NOT NULL
            ORDER BY metric_date DESC, id DESC LIMIT 1
          )
          WHERE user_id = $1
        `,
        [payload.clientId]
      );
    }
    await client.query("COMMIT");

    const metrics = await getClientMetrics(payload.clientId);
    return metrics.find((m) => m.id === rows[0].id);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function updateLatestAgeYearsForClient(clientId, ageYears) {
  const latest = await pool.query(
    `SELECT id FROM progress_metrics WHERE client_id = $1 ORDER BY metric_date DESC, id DESC LIMIT 1`,
    [clientId]
  );
  if (latest.rows[0]) {
    await pool.query(`UPDATE progress_metrics SET age_years = $1 WHERE id = $2`, [
      ageYears,
      latest.rows[0].id,
    ]);
    return { updated: true };
  }
  await createClientMetric({
    clientId,
    metricDate: null,
    ageYears,
    heightCm: null,
    weightKg: null,
    chestCm: null,
    waistCm: null,
    hipsCm: null,
    note: null,
  });
  return { updated: false, created: true };
}

module.exports = {
  getClientMetrics,
  createClientMetric,
  updateLatestAgeYearsForClient,
};
