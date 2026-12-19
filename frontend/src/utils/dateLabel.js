const DAY_MS = 86400000;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** «Сегодня, 19 декабря», «Понедельник, 21 декабря». */
export function dayTitle(date) {
  const diff = Math.round((startOfDay(date) - startOfDay(new Date())) / DAY_MS);
  const near = { "-1": "Вчера", 0: "Сегодня", 1: "Завтра" }[diff];
  const weekday = date.toLocaleDateString("ru-RU", { weekday: "long" });
  return `${near || weekday[0].toUpperCase() + weekday.slice(1)}, ${date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}`;
}
