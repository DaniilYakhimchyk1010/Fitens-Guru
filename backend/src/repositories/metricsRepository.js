const pool = require("../db/pool");
const { bmiSqlExpression } = require("../utils/bmi");

// Дата строкой: объект Date из pg при переводе в JSON сдвигался на день назад (часовой пояс сервера).
const METRIC_DATE = "to_char(metric_date, 'YYYY-MM-DD') AS metric_date";

const METRIC_COLUMNS = `age_years, height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
      ${bmiSqlExpression} AS bmi`;

async function getClientMetrics(clientId) {
  const { rows } = await pool.query(
    `
      SELECT id, client_id, ${METRIC_DATE}, ${METRIC_COLUMNS}
      FROM progress_metrics
      WHERE client_id = $1
      ORDER BY progress_metrics.metric_date DESC, id DESC
    `,
    [clientId]
  );
  return rows;
}

async function createClientMetric(payload) {
  const { rows } = await pool.query(
    `
      INSERT INTO progress_metrics (
        client_id, metric_date, age_years, height_cm, weight_kg, chest_cm, waist_cm, hips_cm, note
      )
      VALUES ($1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8, $9)
      RETURNING id, client_id, ${METRIC_DATE}, ${METRIC_COLUMNS}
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
  return rows[0];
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
