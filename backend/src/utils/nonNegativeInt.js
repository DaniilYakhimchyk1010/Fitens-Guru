/**
 * Отметки прогресса (замеры, вес, подходы, повторы) — только целые числа ≥ 0.
 * Пусто → null. Иначе 400 с понятным текстом.
 */
function optionalNonNegativeInt(value, label, max = 9999) {
  if (value == null || String(value).trim() === "") return null;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw) || Number(raw) > max) {
    const error = new Error(`${label}: укажите целое число от 0 до ${max}`);
    error.statusCode = 400;
    throw error;
  }
  return Number(raw);
}

module.exports = { optionalNonNegativeInt };
