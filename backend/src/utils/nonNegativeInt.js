/**
 * Замеры, подходы, повторы — только целые числа ≥ 0.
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

/** Вес: до двух знаков после точки. Пусто → null. */
function optionalNonNegativeDecimal(value, label, max = 9999, min = 0) {
  if (value == null || String(value).trim() === "") return null;
  const raw = String(value).trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) > max || Number(raw) < min) {
    throw httpError(400, `${label}: укажите число от ${min} до ${max}, не больше двух знаков после запятой`);
  }
  return Number(raw);
}

/** Рост и вес тела: одни пределы для профиля и для замеров, иначе значение из одного места не примет другое. */
const bodyHeight = (value) => optionalNonNegativeDecimal(value, "Рост", 250, 100);
const bodyWeight = (value) => optionalNonNegativeDecimal(value, "Вес", 300, 30);

module.exports = { optionalNonNegativeInt, optionalNonNegativeDecimal, bodyHeight, bodyWeight };
