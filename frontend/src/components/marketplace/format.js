/** Общие форматтеры агрегатора: склонения, формат работы, рейтинг. */
export function plural(n, one, few, many) {
  const m10 = Math.abs(n) % 10;
  const m100 = Math.abs(n) % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const countLabel = (n, one, few, many) => `${n} ${plural(n, one, few, many)}`;

export const WORK_FORMAT_LABELS = {
  online: "Онлайн",
  offline: "Офлайн",
  hybrid: "Онлайн и офлайн",
};

export function formatYears(n) {
  if (n == null) return "";
  return countLabel(n, "год", "года", "лет");
}

/** 4.8 → «4,8». */
export function formatRating(value) {
  if (value == null) return "";
  return Number(value).toLocaleString("ru-RU", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Сколько длилось сотрудничество: «3 недели», «5 месяцев». */
export function formatDuration(days) {
  if (!days) return "";
  if (days < 14) return countLabel(days, "день", "дня", "дней");
  if (days < 60) {
    const w = Math.round(days / 7);
    return countLabel(w, "неделя", "недели", "недель");
  }
  const m = Math.round(days / 30);
  return countLabel(m, "месяц", "месяца", "месяцев");
}

export function formatDateShort(value) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}
