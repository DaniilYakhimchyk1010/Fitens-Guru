/**
 * Проверки даты «тренировки» при отметке выполнения (локальный календарь, как в UI).
 */

function parseYmdToLocalDate(ymd) {
  const s = String(ymd || "").trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isInteger(y) || !Number.isInteger(mo) || !Number.isInteger(d)) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function localIsoDateFromDate(d) {
  if (!d || Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function utcYmdToday() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(
    now.getUTCDate()
  ).padStart(2, "0")}`;
}

/** Верхняя граница «сегодня» по календарю: max(локальная дата сервера, UTC), чтобы реже ломать TZ. */
function calendarCapYmdToday() {
  const local = localIsoDateFromDate(new Date());
  const utc = utcYmdToday();
  return local > utc ? local : utc;
}

function isYmdNotAfterToday(ymd) {
  return String(ymd).slice(0, 10) <= calendarCapYmdToday();
}

/** YYYY-MM-DD из ответа pg (Date, ISO-строка, «сырой» текст). */
function normalizeYmdFromDb(value) {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}-${String(
      value.getUTCDate()
    ).padStart(2, "0")}`;
  }
  return normalizeYmdFromDb(String(value));
}

function addCalendarDaysToYmd(ymd, deltaDays) {
  if (!Number.isInteger(deltaDays)) return null;
  const norm = typeof ymd === "string" && /^\d{4}-\d{2}-\d{2}$/.test(String(ymd).slice(0, 10))
    ? String(ymd).slice(0, 10)
    : normalizeYmdFromDb(ymd);
  if (!norm) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(norm);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + deltaDays);
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;
}

/**
 * Для отметки выполнения: дата сессии не «далеко в будущем» относительно сервера,
 * с +1 календарным днём к cap — чтобы клиент в опережающем TZ не получал ложный «будущий день».
 */
function isYmdWithinClientCompletionCap(ymd) {
  const d = String(ymd || "").trim().slice(0, 10);
  const cap = calendarCapYmdToday();
  const capPlus = addCalendarDaysToYmd(cap, 1) || cap;
  return d <= capPlus;
}

/**
 * ISO UTC для completed_at: выбранный календарный день + полдень UTC (для отображения «выполнено» в UI).
 */
function sessionYmdToUtcNoonIso(sessionYmd) {
  const s = String(sessionYmd || "").trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}T12:00:00.000Z`;
}

function isoWeekdayFromLocalDate(d) {
  if (!d || Number.isNaN(d.getTime())) return null;
  return ((d.getDay() + 6) % 7) + 1;
}

/** Первый день с weekdayCode (1–7) начиная с anchorYmd включительно. */
function firstWeekdayOnOrAfterYmd(anchorYmd, weekdayCode) {
  const anchor = parseYmdToLocalDate(anchorYmd);
  if (!anchor) return null;
  const pw = Number(weekdayCode);
  if (!Number.isInteger(pw) || pw < 1 || pw > 7) return null;
  let d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  for (let i = 0; i < 7; i += 1) {
    if (isoWeekdayFromLocalDate(d) === pw) return localIsoDateFromDate(d);
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return null;
}

/**
 * Дата начала еженедельного задания: не раньше сегодня и совпадает с plannedWeekday.
 * Если передан validFrom с тем же днём недели — используем его (якорь из календаря тренера).
 */
function resolveRecurringTodoValidFrom(validFromInput, plannedWeekday) {
  const today = calendarCapYmdToday();
  const pw = Number(plannedWeekday);
  const inputYmd =
    validFromInput != null && String(validFromInput).trim() !== ""
      ? String(validFromInput).trim().slice(0, 10)
      : null;
  if (inputYmd) {
    const inputDate = parseYmdToLocalDate(inputYmd);
    if (inputDate && isoWeekdayFromLocalDate(inputDate) === pw) {
      return inputYmd >= today ? inputYmd : firstWeekdayOnOrAfterYmd(today, pw);
    }
  }
  return firstWeekdayOnOrAfterYmd(today, pw);
}

/**
 * @param {{ slackBeforeValidFrom?: number }} [options]
 * slackBeforeValidFrom: допуск по нижней границе (CURRENT_DATE vs «сегодня» клиента, TZ).
 */
function todoInValidProgramWindow(todo, sessionYmd, options = {}) {
  const slack = Number(options.slackBeforeValidFrom) || 0;
  const d = String(sessionYmd).trim().slice(0, 10);
  const rawFrom = normalizeYmdFromDb(todo?.valid_from);
  const until = normalizeYmdFromDb(todo?.valid_until);
  const lowerBound =
    rawFrom && slack > 0 ? addCalendarDaysToYmd(rawFrom, -slack) || rawFrom : rawFrom;
  if (lowerBound && d < lowerBound) return false;
  if (until && d > until) return false;
  return true;
}

/**
 * Совпадает ли задача с выбранной датой (день недели, planned_day, valid_from / valid_until).
 * @param {object} todo — строка из client_tasks
 * @param {string} sessionYmd — YYYY-MM-DD
 */
function todoAppliesToSessionDate(todo, sessionYmd) {
  const date = parseYmdToLocalDate(sessionYmd);
  if (!date) return false;
  const wd = ((date.getDay() + 6) % 7) + 1;
  if (String(todo.planned_weekday || "") !== String(wd)) return false;
  if (todo.planned_day) {
    const pd = String(todo.planned_day).slice(0, 10);
    return pd === String(sessionYmd).slice(0, 10);
  }
  return todoInValidProgramWindow(todo, sessionYmd, { slackBeforeValidFrom: 1 });
}

/**
 * Можно ли отметить выполнение на дату sessionYmd:
 * — с planned_day: только эта дата (и день недели должен совпадать, как в календаре);
 * — повторяющаяся без planned_day: любой день в окне программы (отработка в другой день недели).
 */
function todoAllowsClientCompletionSession(todo, sessionYmd) {
  if (!parseYmdToLocalDate(sessionYmd)) return false;
  if (todo.planned_day) {
    return todoAppliesToSessionDate(todo, sessionYmd);
  }
  return todoInValidProgramWindow(todo, sessionYmd, { slackBeforeValidFrom: 1 });
}

module.exports = {
  parseYmdToLocalDate,
  localIsoDateFromDate,
  utcYmdToday,
  calendarCapYmdToday,
  isYmdNotAfterToday,
  normalizeYmdFromDb,
  addCalendarDaysToYmd,
  isYmdWithinClientCompletionCap,
  sessionYmdToUtcNoonIso,
  isoWeekdayFromLocalDate,
  firstWeekdayOnOrAfterYmd,
  resolveRecurringTodoValidFrom,
  todoInValidProgramWindow,
  todoAppliesToSessionDate,
  todoAllowsClientCompletionSession,
};
