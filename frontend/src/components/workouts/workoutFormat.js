import { isNativeApp } from "../../native";

export const WEEKDAYS = [
  { value: 1, short: "Пн", label: "Понедельник" },
  { value: 2, short: "Вт", label: "Вторник" },
  { value: 3, short: "Ср", label: "Среда" },
  { value: 4, short: "Чт", label: "Четверг" },
  { value: 5, short: "Пт", label: "Пятница" },
  { value: 6, short: "Сб", label: "Суббота" },
  { value: 7, short: "Вс", label: "Воскресенье" },
];

export function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export const isCardio = (item) => item.loadType === "cardio" || item.muscleGroup === "cardio";
export const hasWeight = (item) => item.loadType === "weighted" && item.muscleGroup !== "cardio";

/** «4×8, 60 кг» / «15 мин» — нагрузка одного упражнения. */
export function itemLoad(item) {
  if (isCardio(item)) return `${Number(item.sets) > 1 ? `${item.sets} × ` : ""}${item.reps} мин`;
  const work = `${item.sets} × ${item.reps}`;
  return item.weightKg ? `${work}, ${item.weightKg} кг` : work;
}

/** Примерная длительность: повтор — 4 секунды, отдых между подходами — 90 секунд. */
export function estimateMinutes(items) {
  const seconds = items.reduce((sum, i) => {
    const sets = Number(i.sets) || 0;
    const reps = Number(i.reps) || 0;
    return sum + (isCardio(i) ? sets * reps * 60 : sets * (reps * 4 + 90));
  }, 0);
  return Math.max(1, Math.round(seconds / 60 / 5) * 5);
}

/** «5 упражнений, около 45 мин» */
export function workoutSummary(items) {
  const n = items.length;
  if (!n) return "Нет упражнений";
  return `${n} ${plural(n, "упражнение", "упражнения", "упражнений")}, около ${estimateMinutes(items)} мин`;
}

/** Ссылка на опубликованную тренировку. В приложении Android адрес сайта неизвестен — ссылки нет. */
export function workoutLink(id) {
  return isNativeApp() ? "" : `${window.location.origin}/?workout=${id}`;
}

const PENDING_KEY = "fg_open_workout";

/** Ссылку могли открыть до входа: номер тренировки ждёт в sessionStorage, адрес очищается. */
export function rememberWorkoutFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("workout");
  if (!id) return;
  if (/^\d{1,18}$/.test(id)) sessionStorage.setItem(PENDING_KEY, id);
  params.delete("workout");
  const rest = params.toString();
  window.history.replaceState({}, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
}

export const peekPendingWorkout = () => sessionStorage.getItem(PENDING_KEY);
export const clearPendingWorkout = () => sessionStorage.removeItem(PENDING_KEY);
