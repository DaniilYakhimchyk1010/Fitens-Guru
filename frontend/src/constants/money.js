/** 3000 → «30 BYN», 3050 → «30,50 BYN». Валюта хранится в нижнем регистре ("byn"). */
export function formatMoney(cents, currency = "byn") {
  const value = Number(cents || 0) / 100;
  const number = Number.isInteger(value)
    ? value.toLocaleString("ru-RU")
    : value.toLocaleString("ru-RU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${number} ${String(currency || "").toUpperCase()}`;
}

/** «13 января 2027». */
export function formatDateLongRu(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

/** 1 день, 3 дня, 30 дней. */
export function formatDays(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} день`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} дня`;
  return `${n} дней`;
}
