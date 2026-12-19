/**
 * Поля замеров, подходов и повторов принимают только целые числа ≥ 0.
 * type="text" + inputMode="numeric": на телефоне открывается цифровая клавиатура без точки
 * и минуса, а лишние символы отбрасывает digitsOnly (type="number" пропускает «e», «-», «.»).
 */
export const INT_INPUT_PROPS = { type: "text", inputMode: "numeric", pattern: "[0-9]*", autoComplete: "off" };

/** Вес в килограммах: целое или дробное число, запятую и точку можно вводить обе. */
export const DECIMAL_INPUT_PROPS = { type: "text", inputMode: "decimal", autoComplete: "off" };

/** «72,5» → «72.5»: одна точка, не больше двух знаков после неё. */
export function decimalOnly(value) {
  const match = /^(\d{0,4})(\.\d{0,2})?/.exec(String(value ?? "").replace(/,/g, ".").replace(/[^\d.]/g, ""));
  return match ? match[0] : "";
}

/** «40.00» → «40», «42.50» → «42,5». Не число — вернётся как есть. */
export function formatNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) : String(value);
}

export function digitsOnly(value, maxLength = 4) {
  return String(value ?? "").replace(/\D+/g, "").slice(0, maxLength);
}
