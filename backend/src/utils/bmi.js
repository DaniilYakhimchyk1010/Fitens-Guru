/**
 * ИМТ (кг/м²) по массе и росту. Возвращает null при недостаточных данных.
 */
function computeBmi(weightKg, heightCm) {
  const w = weightKg != null ? Number(weightKg) : NaN;
  const h = heightCm != null ? Number(heightCm) : NaN;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  const m = h / 100;
  if (m <= 0) return null;
  const bmi = w / (m * m);
  return Math.round(bmi * 100) / 100;
}

/** Фрагмент SELECT для PostgreSQL (то же правило, что и computeBmi). */
const bmiSqlExpression = `
  CASE
    WHEN height_cm IS NOT NULL AND height_cm > 0
     AND weight_kg IS NOT NULL AND weight_kg > 0
    THEN ROUND((weight_kg / POWER(height_cm / 100.0, 2))::numeric, 2)
    ELSE NULL
  END
`;

module.exports = { computeBmi, bmiSqlExpression };
