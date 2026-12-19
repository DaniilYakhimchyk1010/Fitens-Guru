/**
 * Отметки прогресса (замеры, вес, подходы, повторы) — только целые числа ≥ 0.
 * Пусто → null. Иначе 400 с понятным текстом.
 */
const httpError = require("./httpError");

function optionalNonNegativeInt(value, label, max = 9999) {
  if (value == null || String(value).trim() === "") return null;
  const raw = String(value).trim();
  if (!/^\d+$/.test(raw) || Number(raw) > max) {
    throw httpError(400, `${label}: укажите целое число от 0 до ${max}`);
  }
  return Number(raw);
}

module.exports = { optionalNonNegativeInt };
