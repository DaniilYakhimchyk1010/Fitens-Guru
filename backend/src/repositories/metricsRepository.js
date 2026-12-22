const pool = require("../db/pool");
const { prisma, toDbDate, toId } = require("../db/prisma");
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
  const clientId = toId(payload.clientId);
  const measured = { height_cm: payload.heightCm || null, weight_kg: payload.weightKg || null };

  const id = await prisma.$transaction(async (tx) => {
    await tx.client_profiles.createMany({ data: [{ user_id: clientId }], skipDuplicates: true });
    // Блокировка строки профиля: одновременные замеры обновляют его по очереди.
    await tx.$queryRaw`SELECT 1 FROM client_profiles WHERE user_id = ${clientId} FOR UPDATE`;

    const metric = await tx.progress_metrics.create({
      data: {
        client_id: clientId,
        metric_date: payload.metricDate ? toDbDate(payload.metricDate) : await newestMetricDate(tx, clientId),
        age_years: payload.ageYears || null,
        ...measured,
        chest_cm: payload.chestCm || null,
        waist_cm: payload.waistCm || null,
        hips_cm: payload.hipsCm || null,
        note: payload.note || null,
      },
      select: { id: true },
    });

    for (const column of Object.keys(measured)) {
      if (!measured[column]) continue;
      const latest = await tx.progress_metrics.findFirst({
        where: { client_id: clientId, [column]: { not: null } },
        orderBy: [{ metric_date: "desc" }, { id: "desc" }],
        select: { [column]: true },
      });
      await tx.client_profiles.update({
        where: { user_id: clientId },
        data: { [column]: latest[column], updated_at: new Date() },
      });
    }
    return String(metric.id);
  });

  const metrics = await getClientMetrics(payload.clientId);
  return metrics.find((m) => m.id === id);
}

/** Без даты замер считается самым свежим, даже если дата на устройстве клиента опережает серверную. */
async function newestMetricDate(tx, clientId) {
  const today = toDbDate(new Date());
  const { _max } = await tx.progress_metrics.aggregate({
    where: { client_id: clientId },
    _max: { metric_date: true },
  });
  return _max.metric_date > today ? _max.metric_date : today;
}

async function updateLatestAgeYearsForClient(clientId, ageYears) {
  const latest = await prisma.progress_metrics.findFirst({
    where: { client_id: toId(clientId) },
    orderBy: [{ metric_date: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  if (latest) {
    await prisma.progress_metrics.update({ where: { id: latest.id }, data: { age_years: ageYears } });
    return { updated: true };
  }
  await createClientMetric({ clientId, ageYears });
  return { updated: false, created: true };
}

module.exports = {
  getClientMetrics,
  createClientMetric,
  updateLatestAgeYearsForClient,
};
