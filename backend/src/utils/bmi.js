/**
 * ИМТ (кг/м²) по массе и росту. Возвращает null при недостаточных данных.
 */
function computeBmi(weight, height) {
  const w = weight != null ? Number(weight) : NaN;
  const h = height != null ? Number(height) : NaN;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const m = h / 100;
  if (m <= 0) return null;
  const bmi = w / (m * m);
  return Math.round(bmi * 100) / 100;
}

/** Фрагмент SELECT для PostgreSQL (то же правило, что и computeBmi). */
const bmiSqlExpression = `
  CASE
    WHEN height IS NOT NULL AND height > 0
     AND weight IS NOT NULL AND weight > 0
    THEN ROUND((weight / POWER(height / 100.0, 2))::numeric, 2)
    ELSE NULL
  END
`;

module.exports = { computeBmi, bmiSqlExpression };
