const pool = require("../db/pool");
const { bmiSqlExpression } = require("../utils/bmi");

async function getClientMetrics(clientId) {
  try {
    const query = `
      SELECT id, client_id, metric_date, to_char(metric_date, 'YYYY-MM-DD') AS metric_day, age_years, height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
      ${bmiSqlExpression} AS bmi
      FROM progress_metrics
      WHERE client_id = $1
      ORDER BY metric_date DESC, id DESC
    `;
    const { rows } = await pool.query(query, [clientId]);
    return rows;
  } catch (error) {
    if (error.code !== "42703") {
      throw error;
    }

    try {
      // Backward compatibility for DBs without height_cm column.
      const fallbackHeightQuery = `
        SELECT id, client_id, metric_date, to_char(metric_date, 'YYYY-MM-DD') AS metric_day, age_years, NULL::NUMERIC(5,2) AS height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
        NULL::numeric(5,2) AS bmi
        FROM progress_metrics
        WHERE client_id = $1
        ORDER BY metric_date DESC, id DESC
      `;
      const { rows } = await pool.query(fallbackHeightQuery, [clientId]);
      return rows;
    } catch (fallbackError) {
      if (fallbackError.code !== "42703") {
        throw fallbackError;
      }

      // Backward compatibility for DBs without age_years and height_cm columns.
      const fallbackQuery = `
        SELECT id, client_id, metric_date, to_char(metric_date, 'YYYY-MM-DD') AS metric_day, NULL::SMALLINT AS age_years, NULL::NUMERIC(5,2) AS height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
        NULL::numeric(5,2) AS bmi
        FROM progress_metrics
        WHERE client_id = $1
        ORDER BY metric_date DESC, id DESC
      `;
      const { rows } = await pool.query(fallbackQuery, [clientId]);
      return rows;
    }
  }
}

async function createClientMetric(payload) {
  const valuesWithAgeAndHeight = [
    payload.clientId,
    payload.metricDate || null,
    payload.ageYears || null,
    payload.heightCm || null,
    payload.weightKg || null,
    null,
    payload.chestCm || null,
    payload.waistCm || null,
    payload.hipsCm || null,
    payload.note || null,
  ];

  try {
    const query = `
      INSERT INTO progress_metrics (
        client_id, metric_date, age_years, height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note
      )
      VALUES ($1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, client_id, metric_date, age_years, height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
      ${bmiSqlExpression} AS bmi
    `;
    const { rows } = await pool.query(query, valuesWithAgeAndHeight);
    return rows[0];
  } catch (error) {
    if (error.code !== "42703") {
      throw error;
    }

    try {
      // Backward compatibility for DBs without height_cm column.
      const fallbackHeightQuery = `
        INSERT INTO progress_metrics (
          client_id, metric_date, age_years, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note
        )
        VALUES ($1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8, $9)
        RETURNING id, client_id, metric_date, age_years, NULL::NUMERIC(5,2) AS height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
        NULL::numeric(5,2) AS bmi
      `;
      const fallbackHeightValues = [
        payload.clientId,
        payload.metricDate || null,
        payload.ageYears || null,
        payload.weightKg || null,
        null,
        payload.chestCm || null,
        payload.waistCm || null,
        payload.hipsCm || null,
        payload.note || null,
      ];
      const { rows } = await pool.query(fallbackHeightQuery, fallbackHeightValues);
      return rows[0];
    } catch (fallbackError) {
      if (fallbackError.code !== "42703") {
        throw fallbackError;
      }

      // Backward compatibility for DBs without age_years and height_cm columns.
      const fallbackQuery = `
        INSERT INTO progress_metrics (
          client_id, metric_date, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note
        )
        VALUES ($1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8)
        RETURNING id, client_id, metric_date, NULL::SMALLINT AS age_years, NULL::NUMERIC(5,2) AS height_cm, weight_kg, body_fat_pct, chest_cm, waist_cm, hips_cm, note,
        NULL::numeric(5,2) AS bmi
      `;
      const fallbackValues = [
        payload.clientId,
        payload.metricDate || null,
        payload.weightKg || null,
        null,
        payload.chestCm || null,
        payload.waistCm || null,
        payload.hipsCm || null,
        payload.note || null,
      ];
      const { rows } = await pool.query(fallbackQuery, fallbackValues);
      return rows[0];
    }
  }
}

async function updateLatestAgeYearsForClient(clientId, ageYears) {
  try {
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
  } catch (error) {
    if (error.code !== "42703") {
      throw error;
    }
    const errorMissing = new Error("Колонка возраста недоступна в базе данных");
    errorMissing.statusCode = 500;
    throw errorMissing;
  }
}

module.exports = {
  getClientMetrics,
  createClientMetric,
  updateLatestAgeYearsForClient,
};
