import { formatLog, logForDay } from "./workoutLog";

export function isSameCalendarDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Локальная дата YYYY-MM-DD (для сравнения с полями из API). */
export function localIsoDate(d) {
  if (!d || Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

export function isoWeekdayCodeFromDate(d) {
  if (!d || Number.isNaN(d.getTime())) return null;
  return ((d.getDay() + 6) % 7) + 1;
}

/** Первый день с weekdayCode (1–7) начиная с anchorYmd включительно. */
export function firstWeekdayOnOrAfterYmd(anchorYmd, weekdayCode) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(anchorYmd || "").slice(0, 10));
  if (!m) return null;
  const pw = Number(weekdayCode);
  if (!Number.isInteger(pw) || pw < 1 || pw > 7) return null;
  let d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  for (let i = 0; i < 7; i += 1) {
    if (isoWeekdayCodeFromDate(d) === pw) return localIsoDate(d);
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return null;
}

/** С какой даты показывать еженедельное задание (не раньше выбранного дня в календаре). */
export function coachRecurringTodoValidFrom(selectedDate, plannedWeekday) {
  const today = localIsoDate(new Date());
  const selectedYmd = localIsoDate(selectedDate);
  const selectedWd = isoWeekdayCodeFromDate(selectedDate);
  if (selectedWd === plannedWeekday && selectedYmd >= today) {
    return selectedYmd;
  }
  return firstWeekdayOnOrAfterYmd(today, plannedWeekday);
}

/** Как в backend normalizeYmdFromDb: ISO-строка / Date (UTC-календарь) из API. */
export function normalizeTodoApiDateYmd(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const mo = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${mo}-${day}`;
  }
  return normalizeTodoApiDateYmd(String(value));
}

export function addCalendarDaysYmd(ymd, deltaDays) {
  if (!Number.isInteger(deltaDays)) return null;
  const norm =
    typeof ymd === "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(ymd).slice(0, 10))
      ? String(ymd).slice(0, 10)
      : normalizeTodoApiDateYmd(ymd);
  if (!norm) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

export function isLocalCalendarDateAfterToday(date) {
  if (!date || Number.isNaN(date.getTime())) return false;
  return localIsoDate(date).localeCompare(localIsoDate(new Date())) > 0;
}

/** Можно ли клиенту отметить задачу на выбранную дату (как на бэкенде в completeTodo). */
export function clientCanCompleteTodoOnDate(todo, calendarDate) {
  if (!todo || !calendarDate || Number.isNaN(calendarDate.getTime())) return false;
  if (isLocalCalendarDateAfterToday(calendarDate)) return false;
  const sessionYmd = localIsoDate(calendarDate);
  const from =
    todo.valid_from != null && todo.valid_from !== "" ? normalizeTodoApiDateYmd(todo.valid_from) : null;
  const until =
    todo.valid_until != null && todo.valid_until !== ""
      ? normalizeTodoApiDateYmd(todo.valid_until)
      : null;
  if (from) {
    const slackFrom = addCalendarDaysYmd(from, -1) || from;
    if (sessionYmd < slackFrom) return false;
  }
  if (until && sessionYmd > until) return false;
  if (todo.planned_day) {
    return String(todo.planned_day).slice(0, 10) === sessionYmd;
  }
  return true;
}

/**
 * Для повторяющейся задачи (без planned_day) is_completed в БД один на все вхождения в календаре.
 * На выбранную дату показываем «выполнено» только если completed_at приходится на этот календарный день.
 */
export function todoIsCompletedOnCalendarDate(todo, calendarDate) {
  if (!todo || !calendarDate || Number.isNaN(calendarDate.getTime())) return false;
  // История хранит все прошлые недели, а completed_at — только последнее выполнение.
  if ((todo.logs || []).some((l) => l.day === localIsoDate(calendarDate))) return true;
  if (!todo.is_completed) return false;
  if (todo.planned_day) {
    const pd = String(todo.planned_day).slice(0, 10);
    return pd === localIsoDate(calendarDate);
  }
  if (!todo.completed_at) return false;
  const at = new Date(todo.completed_at);
  if (Number.isNaN(at.getTime())) return false;
  return localIsoDate(at) === localIsoDate(calendarDate);
}

/**
 * Показывать ли задачу в календаре на конкретную дату:
 * — день недели совпадает;
 * — если задан planned_day — только в эту дату;
 * — иначе учитываются valid_from / valid_until (смена программы: старые строки видны только до конца диапазона).
 * — allowedWeekdaySet: задача показывается только если её planned_weekday входит в текущий график клиента
 *   (дни из client_training_days); иначе после удаления дня недели задачи на этот день не отображаются.
 */
export function todoAppliesToCalendarDate(todo, date, allowedWeekdaySet) {
  const wd = ((date.getDay() + 6) % 7) + 1;
  if (String(todo.planned_weekday || "") !== String(wd)) return false;
  if (allowedWeekdaySet instanceof Set) {
    const pw = Number(todo.planned_weekday);
    if (!Number.isInteger(pw) || pw < 1 || pw > 7 || !allowedWeekdaySet.has(pw)) return false;
  }
  if (todo.planned_day) {
    const pd = String(todo.planned_day).slice(0, 10);
    return pd === localIsoDate(date);
  }
  const d = localIsoDate(date);
  const from =
    todo.valid_from != null && todo.valid_from !== "" ? normalizeTodoApiDateYmd(todo.valid_from) : null;
  const until =
    todo.valid_until != null && todo.valid_until !== ""
      ? normalizeTodoApiDateYmd(todo.valid_until)
      : null;
  if (from && d < from) return false;
  if (until && d > until) return false;
  return true;
}

/** Догон: повторяющееся задание без planned_day показать в другой день тренировок клиента (в пределах программы, не в будущем). */
export function todoAppliesToClientCatchupCalendarDate(todo, date, allowedWeekdaySet) {
  if (todo.planned_day || todo.is_completed) return false;
  const schedWd = Number(todo.planned_weekday);
  const cellWd = ((date.getDay() + 6) % 7) + 1;
  if (String(schedWd) === String(cellWd)) return false;
  const d = localIsoDate(date);
  if (d > localIsoDate(new Date())) return false;
  if (allowedWeekdaySet instanceof Set) {
    if (!Number.isInteger(schedWd) || schedWd < 1 || schedWd > 7 || !allowedWeekdaySet.has(schedWd)) {
      return false;
    }
    if (!allowedWeekdaySet.has(cellWd)) return false;
  }
  const from =
    todo.valid_from != null && todo.valid_from !== "" ? normalizeTodoApiDateYmd(todo.valid_from) : null;
  const until =
    todo.valid_until != null && todo.valid_until !== ""
      ? normalizeTodoApiDateYmd(todo.valid_until)
      : null;
  if (from && d < from) return false;
  if (until && d > until) return false;
  return true;
}

export function todoShowsOnWorkoutCalendar(todo, date, allowedWeekdaySet, catchup) {
  if (todoAppliesToCalendarDate(todo, date, allowedWeekdaySet)) return true;
  // Выполненное в другой день остаётся видно в тот день, когда его сделали.
  if (todoIsCompletedOnCalendarDate(todo, date)) return true;
  if (!catchup) return false;
  return todoAppliesToClientCatchupCalendarDate(todo, date, allowedWeekdaySet);
}

export function todoNumeric(plannedOrActual) {
  if (plannedOrActual == null || plannedOrActual === "") return null;
  const n = Number(plannedOrActual);
  return Number.isFinite(n) ? n : null;
}

/** Нагрузка в списке дня: для выполненного — результат, иначе план. */
export function agendaLoad(todo, date, done) {
  const log = done ? logForDay(todo, localIsoDate(date)) : null;
  const value = log || { weight: todo.planned_weight_kg, sets: todo.planned_sets, reps: todo.planned_reps };
  if (String(todo.exercise_load_type || "").toLowerCase() === "cardio") {
    return value.reps != null ? `${Number(value.sets) > 1 ? `${value.sets} × ` : ""}${value.reps} мин` : "";
  }
  return value.reps != null || value.sets != null ? formatLog(value) : "";
}

export function metricActualBelowPlan(planned, actual) {
  const p = todoNumeric(planned);
  const a = todoNumeric(actual);
  if (p == null || a == null) return false;
  return a < p;
}

/** Выполнено на выбранную дату, но хотя бы одна заполненная метрика «факт» строго ниже «плана» */
export function todoHasUnderplannedActuals(todo, calendarDate) {
  if (!todoIsCompletedOnCalendarDate(todo, calendarDate)) return false;
  if (metricActualBelowPlan(todo.planned_sets, todo.actual_sets)) return true;
  const details = logForDay(todo, localIsoDate(calendarDate))?.details;
  const sets = details?.length ? details : [{ weight: todo.actual_weight_kg, reps: todo.actual_reps }];
  return sets.some(
    (s) => metricActualBelowPlan(todo.planned_weight_kg, s.weight) || repsBelowPlan(todo, s.weight, s.reps)
  );
}

/** Меньше повторов с весом больше планового — не отставание от плана. */
export function repsBelowPlan(todo, weight, reps) {
  const heavier = metricActualBelowPlan(weight, todo.planned_weight_kg);
  return !heavier && metricActualBelowPlan(todo.planned_reps, reps);
}

/** Результат за выбранный день: в самом задании лежит только последний. */
export function withDayResult(todo, date) {
  const log = logForDay(todo, localIsoDate(date));
  return log ? { ...todo, actual_weight_kg: log.weight, actual_sets: log.sets, actual_reps: log.reps } : todo;
}
