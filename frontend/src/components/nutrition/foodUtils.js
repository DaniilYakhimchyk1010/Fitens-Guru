/** Общее для питания: приёмы пищи, дни недели, подсчёт порций. */

export const MEALS = [
  { id: "breakfast", label: "Завтрак" },
  { id: "lunch", label: "Обед" },
  { id: "snack", label: "Перекус" },
  { id: "dinner", label: "Ужин" },
];

export const WEEKDAYS = [
  { id: 1, short: "Пн", label: "Понедельник" },
  { id: 2, short: "Вт", label: "Вторник" },
  { id: 3, short: "Ср", label: "Среда" },
  { id: 4, short: "Чт", label: "Четверг" },
  { id: 5, short: "Пт", label: "Пятница" },
  { id: 6, short: "Сб", label: "Суббота" },
  { id: 7, short: "Вс", label: "Воскресенье" },
];

export const MACROS = [
  { key: "proteinG", label: "Белки" },
  { key: "fatG", label: "Жиры" },
  { key: "carbsG", label: "Углеводы" },
];

const KEYS = ["calories", "proteinG", "fatG", "carbsG"];
const r1 = (n) => Math.round(n * 10) / 10;

export const num = (n) => Number(n || 0).toLocaleString("ru-RU", { maximumFractionDigits: 1 });

/** Порция в grams граммов; у base значения указаны на baseGrams. */
export function portion(base, baseGrams, grams) {
  const k = (Number(grams) || 0) / baseGrams;
  return {
    calories: Math.round(base.calories * k),
    proteinG: r1(base.proteinG * k),
    fatG: r1(base.fatG * k),
    carbsG: r1(base.carbsG * k),
  };
}

export function total(list) {
  const t = {};
  for (const key of KEYS) t[key] = r1(list.reduce((n, x) => n + (Number(x[key]) || 0), 0));
  return t;
}

export function toYmd(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftYmd(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  return toYmd(new Date(y, m - 1, d + days));
}

export function dayTitle(ymd) {
  const today = toYmd(new Date());
  if (ymd === today) return "Сегодня";
  if (ymd === shiftYmd(today, -1)) return "Вчера";
  if (ymd === shiftYmd(today, 1)) return "Завтра";
  const [y, m, d] = ymd.split("-").map(Number);
  const s = new Date(y, m - 1, d).toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "long" });
  return s[0].toUpperCase() + s.slice(1);
}

/** Десятичное поле: цифры и одна запятая. */
export const decimalOnly = (value) =>
  String(value ?? "").replace(/\./g, ",").replace(/[^\d,]/g, "").replace(/(,.*),/g, "$1").slice(0, 6);
