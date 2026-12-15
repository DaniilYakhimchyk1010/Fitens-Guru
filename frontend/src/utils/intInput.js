/**
 * Поля отметки прогресса (замеры, вес, подходы, повторы) принимают только целые числа ≥ 0.
 * type="text" + inputMode="numeric": на телефоне открывается цифровая клавиатура без точки
 * и минуса, а лишние символы отбрасывает digitsOnly (type="number" пропускает «e», «-», «.»).
 */
export const INT_INPUT_PROPS = { type: "text", inputMode: "numeric", pattern: "[0-9]*", autoComplete: "off" };

export function digitsOnly(value, maxLength = 4) {
  return String(value ?? "").replace(/\D+/g, "").slice(0, maxLength);
}
