import { formatNumber } from "./intInput";

/** Запись истории задания за день (ГГГГ-ММ-ДД) или null. */
export function logForDay(todo, day) {
  return (todo?.logs || []).find((l) => l.day === day) || null;
}

/** Прошлый результат этого упражнения: последняя запись раньше указанного дня. */
export function previousLog(todo, allTodos, day) {
  const same = (t) =>
    todo.exercise_id && t.exercise_id
      ? String(t.exercise_id) === String(todo.exercise_id)
      : Boolean(todo.exercise_name) && t.exercise_name === todo.exercise_name;
  let best = null;
  for (const t of allTodos || []) {
    if (!same(t)) continue;
    for (const l of t.logs || []) {
      if (l.day < day && (!best || l.day > best.day)) best = l;
    }
  }
  return best;
}

/** Подходы записи. У старых записей есть только сводка: считаем подходы одинаковыми. */
export function logSets(log) {
  if (!log) return [];
  if (Array.isArray(log.details) && log.details.length) return log.details;
  return Array.from({ length: Number(log.sets) || 1 }, () => ({ weight: log.weight, reps: log.reps }));
}

/** «3 × 10, 40 кг», если подходы одинаковые; иначе «40 кг × 10, 42,5 кг × 8». */
export function formatLog(log) {
  const sets = logSets(log);
  if (sets.length === 0) return "—";
  const reps = (s) => (s.reps != null ? formatNumber(s.reps) : "—");
  const kg = (s) => `${formatNumber(s.weight)} кг`;
  const first = sets[0];
  const equal = sets.every((s) => Number(s.weight || 0) === Number(first.weight || 0) && s.reps === first.reps);
  if (equal) return `${sets.length} × ${reps(first)}${first.weight ? `, ${kg(first)}` : ""}`;
  return sets.map((s) => (s.weight ? `${kg(s)} × ${reps(s)}` : reps(s))).join(", ");
}

/** Поднятый вес за запись, кг. */
export function logVolume(log) {
  return logSets(log).reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.reps) || 0), 0);
}
