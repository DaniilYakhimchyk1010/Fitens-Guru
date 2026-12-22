import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api/client";
import TopBar from "./components/TopBar";
import { Button, useUi } from "./components/ui";
import BottomNav from "./components/BottomNav";
import WeekStrip, { getCurrentWeekDates } from "./components/WeekStrip";
import BrandMark from "./components/BrandMark";
import Landing from "./components/Landing";
import { DataCard } from "./components/Cards";
import ClientWorkoutHub, { CheckIcon } from "./components/ClientWorkoutHub";
import ClientMonthCalendar, { monthTitle } from "./components/ClientMonthCalendar";
import MobileDrawer from "./components/MobileDrawer";
import AppSidebar from "./components/AppSidebar";
import CoachCatalogHub from "./components/marketplace/CoachCatalogHub";
import CoachRequestsPanel from "./components/marketplace/CoachRequestsPanel";
import CoachOffersPanel from "./components/marketplace/CoachOffersPanel";
import CoachReviewsPanel from "./components/marketplace/CoachReviewsPanel";
import { DrawerNavButton } from "./components/DrawerNavButton";
import NutritionHub from "./components/nutrition/NutritionHub";
import ChatHub from "./components/chat/ChatHub";
import ClientNutritionPanel from "./components/nutrition/ClientNutritionPanel";
import CoachNotesHub from "./components/CoachNotesHub";
import CoachCardHub from "./components/CoachCardHub";
import CoachListingHub from "./components/CoachListingHub";
import AdminModerationHub from "./components/AdminModerationHub";
import ExerciseInstructionSheet from "./components/ExerciseInstructionSheet";
import {
  IconStats,
  IconManage,
  IconBell,
  IconSearch,
  IconChat,
  IconEye,
  IconLogout,
  IconProfile,
  IconGoal,
  IconCalendar,
  IconHome,
  IconNotes,
  IconSettings,
  IconIdCard,
  IconDumbbell,
} from "./components/Icons";
import ExerciseLibraryModal from "./components/ExerciseLibraryModal";
import AdminCoachDetailModal, {
  CoachCardPreview,
} from "./components/AdminCoachDetailModal";
import AdminUserDetailModal, {
  AdminUserCard,
} from "./components/AdminUserDetailModal";
import AdminClientDetailModal from "./components/AdminClientDetailModal";
import { ageFromBirthDate } from "./utils/ageLabels";
import { genderLabelRu } from "./utils/genderLabel";
import { exerciseAllowsExternalWeight } from "./constants/loadTypes";
import { normalizeMediaUrl } from "./utils/mediaUrl";
import { DECIMAL_INPUT_PROPS, INT_INPUT_PROPS, decimalOnly, digitsOnly, formatNumber } from "./utils/intInput";
import { dayTitle } from "./utils/dateLabel";
import { formatLog, logForDay } from "./utils/workoutLog";
import { countLabel } from "./components/marketplace/format";
import AssignExerciseForm from "./components/coach/AssignExerciseForm";
import TrainingScheduleSection from "./components/TrainingScheduleSection";
import ProgressHub from "./components/ProgressHub";
import PushToggle from "./components/PushToggle";
import { attachPushToUser, detachPushFromUser } from "./push";

function isSameCalendarDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** Локальная дата YYYY-MM-DD (для сравнения с полями из API). */
function localIsoDate(d) {
  if (!d || Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function isoWeekdayCodeFromDate(d) {
  if (!d || Number.isNaN(d.getTime())) return null;
  return ((d.getDay() + 6) % 7) + 1;
}

/** Первый день с weekdayCode (1–7) начиная с anchorYmd включительно. */
function firstWeekdayOnOrAfterYmd(anchorYmd, weekdayCode) {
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
function coachRecurringTodoValidFrom(selectedDate, plannedWeekday) {
  const today = localIsoDate(new Date());
  const selectedYmd = localIsoDate(selectedDate);
  const selectedWd = isoWeekdayCodeFromDate(selectedDate);
  if (selectedWd === plannedWeekday && selectedYmd >= today) {
    return selectedYmd;
  }
  return firstWeekdayOnOrAfterYmd(today, plannedWeekday);
}

/** Как в backend normalizeYmdFromDb: ISO-строка / Date (UTC-календарь) из API. */
function normalizeTodoApiDateYmd(value) {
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

function addCalendarDaysYmd(ymd, deltaDays) {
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

function isLocalCalendarDateAfterToday(date) {
  if (!date || Number.isNaN(date.getTime())) return false;
  return localIsoDate(date).localeCompare(localIsoDate(new Date())) > 0;
}

/** Можно ли клиенту отметить задачу на выбранную дату (как на бэкенде в completeTodo). */
function clientCanCompleteTodoOnDate(todo, calendarDate) {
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
function todoIsCompletedOnCalendarDate(todo, calendarDate) {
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
function todoAppliesToCalendarDate(todo, date, allowedWeekdaySet) {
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
function todoAppliesToClientCatchupCalendarDate(todo, date, allowedWeekdaySet) {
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

function todoShowsOnWorkoutCalendar(todo, date, allowedWeekdaySet, catchup) {
  if (todoAppliesToCalendarDate(todo, date, allowedWeekdaySet)) return true;
  // Выполненное в другой день остаётся видно в тот день, когда его сделали.
  if (todoIsCompletedOnCalendarDate(todo, date)) return true;
  if (!catchup) return false;
  return todoAppliesToClientCatchupCalendarDate(todo, date, allowedWeekdaySet);
}

function todoNumeric(plannedOrActual) {
  if (plannedOrActual == null || plannedOrActual === "") return null;
  const n = Number(plannedOrActual);
  return Number.isFinite(n) ? n : null;
}

/** Наши сообщения приходят по-русски; служебные коды Google человеку не показываем. */
function oauthErrorText(message, fallback) {
  if (message === "access_denied") return "Вы не дали доступ к аккаунту Google";
  return /[а-яё]/i.test(message || "") ? message : fallback;
}

/** Нагрузка в списке дня: для выполненного — результат, иначе план. */
function agendaLoad(todo, date, done) {
  const log = done ? logForDay(todo, localIsoDate(date)) : null;
  const value = log || { weight: todo.planned_weight_kg, sets: todo.planned_sets, reps: todo.planned_reps };
  if (String(todo.exercise_load_type || "").toLowerCase() === "cardio") {
    return value.reps != null ? `${Number(value.sets) > 1 ? `${value.sets} × ` : ""}${value.reps} мин` : "";
  }
  return value.reps != null || value.sets != null ? formatLog(value) : "";
}

function metricActualBelowPlan(planned, actual) {
  const p = todoNumeric(planned);
  const a = todoNumeric(actual);
  if (p == null || a == null) return false;
  return a < p;
}

/** Выполнено на выбранную дату, но хотя бы одна заполненная метрика «факт» строго ниже «плана» */
function todoHasUnderplannedActuals(todo, calendarDate) {
  if (!todoIsCompletedOnCalendarDate(todo, calendarDate)) return false;
  if (metricActualBelowPlan(todo.planned_sets, todo.actual_sets)) return true;
  const details = logForDay(todo, localIsoDate(calendarDate))?.details;
  const sets = details?.length ? details : [{ weight: todo.actual_weight_kg, reps: todo.actual_reps }];
  return sets.some(
    (s) => metricActualBelowPlan(todo.planned_weight_kg, s.weight) || repsBelowPlan(todo, s.weight, s.reps)
  );
}

/** Меньше повторов с весом больше планового — не отставание от плана. */
function repsBelowPlan(todo, weight, reps) {
  const heavier = metricActualBelowPlan(weight, todo.planned_weight_kg);
  return !heavier && metricActualBelowPlan(todo.planned_reps, reps);
}

/** Результат за выбранный день: в самом задании лежит только последний. */
function withDayResult(todo, date) {
  const log = logForDay(todo, localIsoDate(date));
  return log ? { ...todo, actual_weight_kg: log.weight, actual_sets: log.sets, actual_reps: log.reps } : todo;
}

function todayIsoDateInputMax() {
  const d = new Date();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mo}-${day}`;
}

// До ответа сервера ничего не открываем, чтобы форма своего плана не мелькала у клиента с тренером.
const NO_CLIENT_ACCESS = { selfPlan: false, coach: false, chat: false, nutrition: false };

/** Черновики комментариев тренера из актуальных задач выбранного клиента. */
function coachCommentDraftsFromTodos(todos) {
  const drafts = {};
  for (const todo of todos || []) {
    const text = todo.coach_comment != null ? String(todo.coach_comment).trim() : "";
    if (text) drafts[todo.id] = text;
  }
  return drafts;
}

/** Проверка даты рождения как при регистрации; null — ок, иначе текст ошибки. */
function validateBirthDateForRegistration(birthIso) {
  const s = String(birthIso || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return "Укажите дату рождения в формате ГГГГ-ММ-ДД";
  }
  const age = ageFromBirthDate(s);
  if (age == null) {
    return "Укажите дату рождения в формате ГГГГ-ММ-ДД";
  }
  const todayMax = todayIsoDateInputMax();
  if (s > todayMax) {
    return "Дата рождения не может быть в будущем";
  }
  if (age < 10) {
    return "Регистрация доступна с 10 лет";
  }
  if (age > 120) {
    return "Укажите корректную дату рождения";
  }
  return null;
}

/** Имя и фамилия из полей API (first_name / last_name). */
function formatCoachClientFullName(client) {
  if (!client) return "";
  const parts = [client.first_name, client.last_name]
    .map((x) => (x != null ? String(x).trim() : ""))
    .filter(Boolean);
  return parts.join(" ");
}

function formatShortDateRu(value) {
  if (value == null || value === "") return "—";
  const s = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [y, mo, d] = s.split("-");
  return `${d}.${mo}.${y}`;
}

function formatMetricNum(value, unit = "") {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const text = formatNumber(Math.round(n * 10) / 10);
  return unit ? `${text} ${unit}` : text;
}

function formatUserListLabel(user) {
  if (!user?.email) return "";
  const name = formatCoachClientFullName(user);
  return name ? `${user.email}, ${name}` : user.email;
}

const ADMIN_ROLE_LABELS = {
  CLIENT: "Клиент",
  COACH: "Тренер",
  ADMIN: "Админ",
};

function AdminUserRoles({ roles }) {
  if (!Array.isArray(roles) || roles.length === 0) {
    return <span className="role-chip role-chip--empty">Нет роли</span>;
  }
  return (
    <div className="admin-user-roles">
      {roles.map((code) => (
        <span key={code} className={`role-chip role-chip--${String(code).toLowerCase()}`}>
          {ADMIN_ROLE_LABELS[code] || code}
        </span>
      ))}
    </div>
  );
}

function emptyCoachCardDraft(coach = {}) {
  return {
    firstName: coach.firstName || "",
    lastName: coach.lastName || "",
    ageYears: coach.ageYears != null ? String(coach.ageYears) : "",
    achievements: coach.achievements || "",
    photoFile: null,
  };
}

const WEEKDAY_OPTIONS = [
  { value: 1, label: "Понедельник" },
  { value: 2, label: "Вторник" },
  { value: 3, label: "Среда" },
  { value: 4, label: "Четверг" },
  { value: 5, label: "Пятница" },
  { value: 6, label: "Суббота" },
  { value: 7, label: "Воскресенье" },
];

/** Последнее непустое значение замера: вес, рост и обхваты записывают по отдельности. */
function latestMetricOf(metrics, field) {
  return (metrics || []).find((m) => m[field] != null && m[field] !== "") || null;
}

function CoachClientProfileCard({
  client,
  metrics = [],
  trainingDays = [],
  programs = [],
  workoutTodos = [],
}) {
  if (!client) return null;
  const fullName = formatCoachClientFullName(client);
  const displayName = fullName || client.email || "Клиент";
  const age = ageFromBirthDate(client.birth_date);
  const latestMetric = Array.isArray(metrics) && metrics.length > 0 ? metrics[0] : null;
  // Замеры загружаются при открытии клиента и свежее списка клиентов.
  const height = latestMetricOf(metrics, "height_cm")?.height_cm ?? client.height_cm;
  const weight = latestMetricOf(metrics, "weight_kg")?.weight_kg ?? client.weight_kg;
  const bodyFat =
    client.body_fat_pct != null
      ? client.body_fat_pct
      : latestMetric?.body_fat_pct != null
        ? latestMetric.body_fat_pct
        : null;
  const trainingDayLabels = (trainingDays || [])
    .map(
      (day) =>
        WEEKDAY_OPTIONS.find((o) => Number(o.value) === Number(day.weekday_code))?.label ||
        `День ${day.weekday_code}`
    )
    .filter(Boolean);
  const pendingTodos = (workoutTodos || []).filter((t) => !t.is_completed).length;
  const doneTodos = (workoutTodos || []).filter((t) => t.is_completed).length;
  const totalTodos = doneTodos + pendingTodos;
  const inactive = client.is_active === false;
  const birthLine =
    client.birth_date != null && String(client.birth_date).trim() !== ""
      ? `${formatShortDateRu(client.birth_date)}${age != null ? `, ${age} лет` : ""}`
      : "—";
  const bodyLine = [
    height != null ? formatMetricNum(height, "см") : null,
    weight != null ? formatMetricNum(weight, "кг") : null,
    bodyFat != null ? formatMetricNum(bodyFat, "% жира") : null,
  ]
    .filter(Boolean)
    .join(", ");
  const hasContext =
    Boolean(client.training_goal) ||
    Boolean(client.health_constraints) ||
    Boolean(client.profile_notes);

  const profileRows = [
    { label: "Пол", value: genderLabelRu(client.gender) },
    { label: "Возраст", value: birthLine },
    { label: "Параметры", value: bodyLine || "—" },
    { label: "Телефон", value: client.phone ? String(client.phone) : "—" },
    {
      label: "С вами с",
      value: formatShortDateRu(client.assigned_at),
    },
  ];

  const latestRows = [
    ["Вес", "weight_kg", "кг"],
    ["Рост", "height_cm", "см"],
    ["ИМТ", "bmi", ""],
    ["Грудь", "chest_cm", "см"],
    ["Талия", "waist_cm", "см"],
    ["Бёдра", "hips_cm", "см"],
  ].flatMap(([label, field, unit]) => {
    const metric = latestMetricOf(metrics, field);
    return metric
      ? [{ label, value: formatMetricNum(metric[field], unit), date: formatShortDateRu(metric.metric_date) }]
      : [];
  });

  return (
    <article className="list-wrap coach-client-profile" aria-label={`Клиент ${displayName}`}>
      <header className="coach-client-profile__head">
        <h3 className="coach-client-profile__name">{displayName}</h3>
        <p className="coach-client-profile__meta">
          {fullName ? <span>{client.email}</span> : null}
          <span className={inactive ? "is-warn" : "is-ok"}>
            {inactive ? "Неактивен" : "Активен"}
          </span>
        </p>
      </header>

      <section className="coach-client-profile__section" aria-labelledby="ccp-profile">
        <h4 id="ccp-profile" className="coach-client-profile__section-title">
          Профиль
        </h4>
        <dl className="coach-client-profile__rows">
          {profileRows.map((row) => (
            <div key={row.label} className="coach-client-profile__row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {hasContext ? (
        <section className="coach-client-profile__section" aria-labelledby="ccp-context">
          <h4 id="ccp-context" className="coach-client-profile__section-title">
            О клиенте
          </h4>
          <div className="coach-client-profile__prose">
            {client.training_goal ? (
              <p>
                <span>Цель</span>
                {client.training_goal}
              </p>
            ) : null}
            {client.health_constraints ? (
              <p>
                <span>Ограничения</span>
                {client.health_constraints}
              </p>
            ) : null}
            {client.profile_notes ? (
              <p>
                <span>Заметки</span>
                {client.profile_notes}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="coach-client-profile__section" aria-labelledby="ccp-work">
        <h4 id="ccp-work" className="coach-client-profile__section-title">
          Тренировки
        </h4>
        <p className="coach-client-profile__summary">
          <span>
            {trainingDayLabels.length > 0
              ? trainingDayLabels.join(", ")
              : "Дни тренировок не заданы"}
          </span>
          {programs?.length ? <span>{countLabel(programs.length, "программа", "программы", "программ")}</span> : null}
          {totalTodos ? (
            <span>
              Выполнено упражнений: {doneTodos} из {totalTodos}
            </span>
          ) : null}
          {metrics?.length ? <span>{countLabel(metrics.length, "замер", "замера", "замеров")}</span> : null}
        </p>
      </section>

      {latestMetric && latestRows.length > 0 ? (
        <section className="coach-client-profile__section" aria-labelledby="ccp-metric">
          <h4 id="ccp-metric" className="coach-client-profile__section-title">
            Последние замеры
          </h4>
          <dl className="coach-client-profile__rows coach-client-profile__rows--compact">
            {latestRows.map((row) => (
              <div key={row.label} className="coach-client-profile__row">
                <dt>{row.label}</dt>
                <dd>
                  {row.value}
                  <span className="muted">, {row.date}</span>
                </dd>
              </div>
            ))}
          </dl>
          {latestMetric.note ? (
            <p className="coach-client-profile__note muted">{latestMetric.note}</p>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}

const BODY_METRIC_SERIES_FIELDS = [
  { field: "weight_kg", title: "Вес", unit: "кг", decimals: 1 },
  { field: "bmi", title: "ИМТ", unit: "кг/м²", decimals: 2 },
  { field: "height_cm", title: "Рост", unit: "см", decimals: 1 },
  { field: "chest_cm", title: "Грудь", unit: "см", decimals: 1 },
  { field: "waist_cm", title: "Талия", unit: "см", decimals: 1 },
  { field: "hips_cm", title: "Бёдра", unit: "см", decimals: 1 },
];

function parseProgressMetricNumber(raw) {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function sortedProgressMetricsAsc(metrics) {
  return [...metrics].sort((a, b) => {
    const da = a.metric_date ? String(a.metric_date) : "";
    const db = b.metric_date ? String(b.metric_date) : "";
    return da.localeCompare(db) || Number(a.id) - Number(b.id);
  });
}

function fmtRuFixed(n, decimals) {
  return n.toFixed(decimals).replace(".", ",");
}

function formatSignedDelta(delta, unit, decimals) {
  if (delta == null || !Number.isFinite(delta)) return null;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${fmtRuFixed(delta, decimals)} ${unit}`;
}

/** Где последнее значение в диапазоне min…max истории (шкала прогресса по ряду). */
function latestPercentInHistoryRange(values) {
  if (!values.length) return 0;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const last = values[values.length - 1];
  const span = max - min;
  if (span < 1e-9) return 100;
  return Math.round(((last - min) / span) * 100);
}

function buildBodyMetricInsights(metrics) {
  const asc = sortedProgressMetricsAsc(metrics);
  return BODY_METRIC_SERIES_FIELDS.map((def) => {
    const values = [];
    for (const m of asc) {
      const v = parseProgressMetricNumber(m[def.field]);
      if (v != null) values.push(v);
    }
    if (values.length === 0) {
      return { key: def.field, title: def.title, empty: true, progressPercent: 0 };
    }
    const first = values[0];
    const last = values[values.length - 1];
    const deltaFirst = values.length >= 2 ? last - first : null;
    const deltaPrev =
      values.length >= 2 ? last - values[values.length - 2] : null;
    return {
      key: def.field,
      title: def.title,
      unit: def.unit,
      decimals: def.decimals,
      empty: false,
      latestDisplay: `${fmtRuFixed(last, def.decimals)} ${def.unit}`,
      sparklineValues: values,
      deltaFirstDisplay:
        deltaFirst != null ? formatSignedDelta(deltaFirst, def.unit, def.decimals) : null,
      deltaPrevDisplay:
        deltaPrev != null ? formatSignedDelta(deltaPrev, def.unit, def.decimals) : null,
      progressPercent: latestPercentInHistoryRange(values),
      recordCount: values.length,
    };
  });
}

function formatMetricChartAxisDate(metricDateRaw) {
  const s = metricDateRaw ? String(metricDateRaw).trim() : "";
  if (s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [, mo, d] = s.slice(0, 10).split("-");
    return `${d}.${mo}`;
  }
  return s.slice(0, 10) || "—";
}

function metricColumnSeriesForField(metricsAsc, field) {
  const points = [];
  for (const m of metricsAsc) {
    const v = parseProgressMetricNumber(m[field]);
    if (v == null) continue;
    points.push({
      dateLabel: formatMetricChartAxisDate(m.metric_date),
      sortKey: m.metric_date ? String(m.metric_date).slice(0, 10) : `${points.length}`,
      value: v,
    });
  }
  return points;
}

function columnBarHeightsPercents(values) {
  if (values.length === 0) return [];
  const mn = Math.min(...values);
  const mx = Math.max(...values);
  const span = mx - mn;
  if (span < 1e-12) return values.map(() => 92);
  return values.map((v) => {
    const pct = ((v - mn) / span) * 82 + 10;
    return Math.min(100, Math.max(12, pct));
  });
}

/** Столбики по датам замера в духе диаграммы Excel */
function MetricColumnChart({ points, unit, decimals }) {
  if (!points.length) return null;
  const values = points.map((p) => p.value);
  const heights = columnBarHeightsPercents(values);
  const mn = Math.min(...values);
  const mx = Math.max(...values);
  const ariaLabel = `${points.length} точек: от ${fmtRuFixed(mn, decimals)} до ${fmtRuFixed(mx, decimals)} ${unit}`;
  return (
    <div className="stats-column-chart" role="region" aria-label={ariaLabel}>
      <div className="stats-column-chart-inner">
        <div className="stats-column-chart-grid" aria-hidden />
        <div className="stats-column-chart-bars">
          {points.map((p, i) => (
            <div key={`${p.sortKey}-${i}`} className="stats-column-chart-cluster">
              <span className="stats-column-chart-value-top">
                {fmtRuFixed(p.value, decimals)}
              </span>
              <div className="stats-column-chart-bar-stack">
                <div
                  className="stats-column-chart-bar"
                  style={{ height: `${heights[i]}%` }}
                  title={`${p.dateLabel}: ${fmtRuFixed(p.value, decimals)} ${unit}`}
                />
              </div>
              <span className="stats-column-chart-date">{p.dateLabel}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TopBarStatsButton({ onClick }) {
  return (
    <button type="button" className="topbar-stats-btn" onClick={onClick} aria-label="Статистика">
      <IconStats />
    </button>
  );
}

function TopBarSettingsButton({ onClick }) {
  return (
    <button type="button" className="topbar-settings-btn" onClick={onClick} aria-label="Настройки">
      <IconManage />
    </button>
  );
}

function TopBarLogoutButton({ onClick }) {
  return (
    <button
      type="button"
      className="topbar-logout-btn"
      onClick={onClick}
      aria-label="Выйти из аккаунта"
      title="Выйти"
    >
      <IconLogout />
      <span className="topbar-logout-btn__label">Выйти</span>
    </button>
  );
}

function TopBarNotificationsButton({ unreadCount, onClick }) {
  const hasUnread = Number(unreadCount) > 0;
  return (
    <Button
      variant="icon"
      className="fg-bell"
      onClick={onClick}
      aria-label={
        hasUnread ? `Уведомления, непрочитано: ${unreadCount}` : "Уведомления, нет новых"
      }
    >
      <IconBell size={24} />
      {hasUnread ? <span className="fg-bell__dot" aria-hidden="true" /> : null}
    </Button>
  );
}

/** Публичные страницы без входа: «/» — лендинг, «/login» и «/register» — формы. */
function readPublicRoute() {
  const path = window.location.pathname;
  if (path.startsWith("/register")) return "register";
  if (path.startsWith("/login")) return "login";
  return "landing";
}

function App() {
  const { confirm: confirmAction } = useUi();
  const [publicRoute, setPublicRoute] = useState(readPublicRoute);
  const [authMode, setAuthMode] = useState(() => (readPublicRoute() === "register" ? "register" : "login"));
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);

  // Кнопка «Назад» в браузере: лендинг ↔ вход ↔ регистрация.
  useEffect(() => {
    const onPopState = () => {
      const route = readPublicRoute();
      setPublicRoute(route);
      if (route !== "landing") setAuthMode(route);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [authForm, setAuthForm] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    accountType: "client",
  });
  const [publicCoaches, setPublicCoaches] = useState([]);
  const [coachCardDrafts, setCoachCardDrafts] = useState({});
  const [coachCardSavingId, setCoachCardSavingId] = useState("");
  const [adminCoachDetailId, setAdminCoachDetailId] = useState("");
  const [clientProfile, setClientProfile] = useState(null);
  const [clientProfileDraft, setClientProfileDraft] = useState({
    firstName: "",
    lastName: "",
    birthDate: "",
    trainingGoal: "",
    heightCm: "",
    weightKg: "",
    photoFile: null,
  });
  const [clientProfileSaving, setClientProfileSaving] = useState(false);
  const [health, setHealth] = useState(null);
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [coachClients, setCoachClients] = useState([]);
  const [selectedCoachClientId, setSelectedCoachClientId] = useState("");
  const [adminClientEmail, setAdminClientEmail] = useState("");
  const [adminUserQuery, setAdminUserQuery] = useState("");
  const [adminRoleFilter, setAdminRoleFilter] = useState("ALL");
  const [programs, setPrograms] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [workoutTodos, setWorkoutTodos] = useState([]);
  const [trainingDays, setTrainingDays] = useState([]);
  const [newTrainingDays, setNewTrainingDays] = useState([]);
  const [selectedTrainingWeekday, setSelectedTrainingWeekday] = useState("");
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());
  const [selectedCalendarDate, setSelectedCalendarDate] = useState(() => new Date());
  const [todoStatusFilter, setTodoStatusFilter] = useState("all");
  const [todoCommentFilter, setTodoCommentFilter] = useState("all");
  const [selectedExerciseHistory, setSelectedExerciseHistory] = useState("");
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showSettingsPassword, setShowSettingsPassword] = useState(false);
  const [roleDrafts, setRoleDrafts] = useState({});
  const [coachClientDraft, setCoachClientDraft] = useState({
    coachId: "",
    clientId: "",
  });
  const [openedTodoInstructionId, setOpenedTodoInstructionId] = useState("");
  const [instructionTab, setInstructionTab] = useState("guide");
  const [todoDrafts, setTodoDrafts] = useState({});
  const [coachCommentDrafts, setCoachCommentDrafts] = useState({});
  const [error, setError] = useState("");
  const [coachPanelsOpen, setCoachPanelsOpen] = useState({
    clients: true,
    createTodo: true,
    programs: true,
    metrics: true,
  });
  const [isCompactLayout, setIsCompactLayout] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(max-width: 1023px)").matches : false
  );
  const [clientMobileTab, setClientMobileTab] = useState("workouts");
  const [coachMobileTab, setCoachMobileTab] = useState("clients");
  /** Вкладка «Карточка» тренера: сама карточка или размещение в каталоге. */
  const [coachCardView, setCoachCardView] = useState("card");
  /** Сколько новых заявок из каталога ждут ответа тренера (бейдж в меню). */
  const [coachRequestCount, setCoachRequestCount] = useState(0);
  const [coachProfileEditing, setCoachProfileEditing] = useState(false);
  const [adminMobileTab, setAdminMobileTab] = useState("users");
  const [adminOpsTab, setAdminOpsTab] = useState("coaches");
  const [adminOpsUserQuery, setAdminOpsUserQuery] = useState("");
  const [adminUserDetailId, setAdminUserDetailId] = useState("");
  const [adminClientDetailId, setAdminClientDetailId] = useState("");
  const [coachWorkspaceTab, setCoachWorkspaceTab] = useState("client");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [statsModalOpen, setStatsModalOpen] = useState(false);
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);
  const [notificationsData, setNotificationsData] = useState({ items: [], unread_count: 0 });
  const [exerciseLibraryModalOpen, setExerciseLibraryModalOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  // Чат и питание открывает только тариф текущего тренера (сотрудничество).
  const [clientAccess, setClientAccess] = useState(NO_CLIENT_ACCESS);
  const [settingsDraft, setSettingsDraft] = useState({
    firstName: "",
    lastName: "",
    email: "",
    birthDate: "",
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const settingsNeedsPassword = Boolean(
    currentUser &&
      (settingsDraft.newPassword.trim() ||
        settingsDraft.email.trim().toLowerCase() !== String(currentUser.email || "").toLowerCase())
  );
  const coachOnlyView =
    currentUser?.roles?.includes("COACH") && !currentUser?.roles?.includes("ADMIN");
  // Тренер без одобренной карточки начинает с неё: это его следующий шаг.
  useEffect(() => {
    if (!coachOnlyView) return undefined;
    let cancelled = false;
    api
      .getMyCoachCard()
      .then((card) => {
        if (!cancelled && card?.moderation?.status !== "approved") setCoachMobileTab("card");
      })
      .catch(() => null);
    return () => {
      cancelled = true;
    };
  }, [coachOnlyView, currentUser?.id]);
  const adminLoadedClientUser = useMemo(() => {
    const email = adminClientEmail.trim().toLowerCase();
    if (!email) return null;
    return (
      users.find((u) => String(u.email || "").trim().toLowerCase() === email) || null
    );
  }, [users, adminClientEmail]);
  const activeTrainingWeekdaySet = useMemo(() => {
    const s = new Set();
    for (const d of trainingDays) {
      const c = Number(d.weekday_code);
      if (Number.isInteger(c) && c >= 1 && c <= 7) s.add(c);
    }
    return s;
  }, [trainingDays]);
  const selectedCalendarWeekday = isoWeekdayCodeFromDate(selectedCalendarDate);
  const calendarMonthLabel = monthTitle(calendarCursor);
  const selectedDateLabel = selectedCalendarDate.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const calendarToday = new Date();
  const useWorkoutCalendarCatchup = Boolean(currentUser?.roles?.includes("CLIENT"));
  const selectedDateTodos = workoutTodos.filter((todo) =>
    todoShowsOnWorkoutCalendar(
      todo,
      selectedCalendarDate,
      activeTrainingWeekdaySet,
      false
    )
  );
  // Невыполненное в прошлые дни предлагаем только сегодня и отдельно от плана дня.
  const missedTodos =
    useWorkoutCalendarCatchup && localIsoDate(selectedCalendarDate) === localIsoDate(calendarToday)
      ? workoutTodos.filter(
          (todo) =>
            !selectedDateTodos.includes(todo) &&
            todoShowsOnWorkoutCalendar(todo, calendarToday, activeTrainingWeekdaySet, true)
        )
      : [];
  const filteredSelectedDateTodos = selectedDateTodos.filter((todo) => {
    const statusOk =
      todoStatusFilter === "all" ||
      (todoStatusFilter === "completed" && todoIsCompletedOnCalendarDate(todo, selectedCalendarDate)) ||
      (todoStatusFilter === "pending" && !todoIsCompletedOnCalendarDate(todo, selectedCalendarDate));
    const commentOk =
      todoCommentFilter === "all" ||
      (todoCommentFilter === "with_comment" &&
        (Boolean(todo.coach_comment) || (todo.comments || []).length > 0)) ||
      (todoCommentFilter === "without_comment" &&
        !todo.coach_comment &&
        (todo.comments || []).length === 0);
    return statusOk && commentOk;
  }).map((todo) => withDayResult(todo, selectedCalendarDate));
  const monthCells = useMemo(() => {
    const firstDay = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), 1);
    const daysInMonth = new Date(
      calendarCursor.getFullYear(),
      calendarCursor.getMonth() + 1,
      0
    ).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells = [];

    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ key: `empty-start-${i}`, isEmpty: true });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth(), day);
      const weekday = ((date.getDay() + 6) % 7) + 1;
      const dayTodos = workoutTodos.filter((todo) =>
        todoShowsOnWorkoutCalendar(todo, date, activeTrainingWeekdaySet, false)
      );
      const completedCount = dayTodos.filter((todo) =>
        todoIsCompletedOnCalendarDate(todo, date)
      ).length;
      cells.push({
        key: `day-${day}`,
        isEmpty: false,
        day,
        date,
        weekday,
        todosCount: dayTodos.length,
        completedCount,
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push({ key: `empty-end-${cells.length}`, isEmpty: true });
    }

    return cells;
  }, [calendarCursor, workoutTodos, activeTrainingWeekdaySet, useWorkoutCalendarCatchup]);
  const exerciseOptions = useMemo(() => {
    const seen = new Set();
    const options = [];
    workoutTodos.forEach((todo) => {
      const exerciseName = (todo.exercise_name || todo.title || "").trim();
      if (!exerciseName || seen.has(exerciseName)) return;
      seen.add(exerciseName);
      options.push(exerciseName);
    });
    return options.sort((a, b) => a.localeCompare(b, "ru"));
  }, [workoutTodos]);
  const effectiveExerciseHistory = selectedExerciseHistory || exerciseOptions[0] || "";
  const weeklyExerciseHistoryRows = useMemo(() => {
    if (!effectiveExerciseHistory) return [];

    const getWeekStartIso = (sourceDate) => {
      const baseDate = new Date(sourceDate);
      if (Number.isNaN(baseDate.getTime())) return null;
      const day = (baseDate.getDay() + 6) % 7;
      const monday = new Date(baseDate);
      monday.setDate(baseDate.getDate() - day);
      const year = monday.getFullYear();
      const month = String(monday.getMonth() + 1).padStart(2, "0");
      const date = String(monday.getDate()).padStart(2, "0");
      return `${year}-${month}-${date}`;
    };

    const byWeek = {};
    workoutTodos
      .filter((todo) => (todo.exercise_name || todo.title || "").trim() === effectiveExerciseHistory)
      .forEach((todo) => {
        const weekKey = getWeekStartIso(todo.completed_at || todo.created_at);
        if (!weekKey) return;
        if (!byWeek[weekKey]) {
          byWeek[weekKey] = {
            weekStart: weekKey,
            plannedWeightSum: 0,
            plannedWeightCount: 0,
            plannedSetsSum: 0,
            plannedSetsCount: 0,
            plannedRepsSum: 0,
            plannedRepsCount: 0,
            actualWeightSum: 0,
            actualWeightCount: 0,
            actualSetsSum: 0,
            actualSetsCount: 0,
            actualRepsSum: 0,
            actualRepsCount: 0,
            completed: 0,
            total: 0,
          };
        }
        const week = byWeek[weekKey];
        week.total += 1;
        if (todo.is_completed) week.completed += 1;

        if (todo.planned_weight_kg != null) {
          week.plannedWeightSum += Number(todo.planned_weight_kg);
          week.plannedWeightCount += 1;
        }
        if (todo.planned_sets != null) {
          week.plannedSetsSum += Number(todo.planned_sets);
          week.plannedSetsCount += 1;
        }
        if (todo.planned_reps != null) {
          week.plannedRepsSum += Number(todo.planned_reps);
          week.plannedRepsCount += 1;
        }
        if (todo.actual_weight_kg != null) {
          week.actualWeightSum += Number(todo.actual_weight_kg);
          week.actualWeightCount += 1;
        }
        if (todo.actual_sets != null) {
          week.actualSetsSum += Number(todo.actual_sets);
          week.actualSetsCount += 1;
        }
        if (todo.actual_reps != null) {
          week.actualRepsSum += Number(todo.actual_reps);
          week.actualRepsCount += 1;
        }
      });

    const avg = (sum, count) => (count ? (sum / count).toFixed(1) : "-");
    return Object.values(byWeek)
      .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
      .map((week) => ({
        weekStart: week.weekStart,
        plannedWeight: avg(week.plannedWeightSum, week.plannedWeightCount),
        plannedSets: avg(week.plannedSetsSum, week.plannedSetsCount),
        plannedReps: avg(week.plannedRepsSum, week.plannedRepsCount),
        actualWeight: avg(week.actualWeightSum, week.actualWeightCount),
        actualSets: avg(week.actualSetsSum, week.actualSetsCount),
        actualReps: avg(week.actualRepsSum, week.actualRepsCount),
        completedRatio: `${week.completed}/${week.total}`,
      }));
  }, [effectiveExerciseHistory, workoutTodos]);
  const weeklyMetricsHistoryRows = useMemo(() => {
    const byWeek = {};

    const getWeekStartIso = (sourceDate) => {
      const baseDate = new Date(sourceDate);
      if (Number.isNaN(baseDate.getTime())) return null;
      const day = (baseDate.getDay() + 6) % 7;
      const monday = new Date(baseDate);
      monday.setDate(baseDate.getDate() - day);
      const year = monday.getFullYear();
      const month = String(monday.getMonth() + 1).padStart(2, "0");
      const date = String(monday.getDate()).padStart(2, "0");
      return `${year}-${month}-${date}`;
    };

    metrics.forEach((metric) => {
      const weekKey = getWeekStartIso(metric.metric_date || metric.created_at);
      if (!weekKey) return;
      if (!byWeek[weekKey]) {
        byWeek[weekKey] = {
          weekStart: weekKey,
          heightSum: 0,
          heightCount: 0,
          weightSum: 0,
          weightCount: 0,
          bmiSum: 0,
          bmiCount: 0,
          chestSum: 0,
          chestCount: 0,
          waistSum: 0,
          waistCount: 0,
          hipsSum: 0,
          hipsCount: 0,
          total: 0,
        };
      }

      const week = byWeek[weekKey];
      week.total += 1;
      if (metric.height_cm != null) {
        week.heightSum += Number(metric.height_cm);
        week.heightCount += 1;
      }
      if (metric.weight_kg != null) {
        week.weightSum += Number(metric.weight_kg);
        week.weightCount += 1;
      }
      if (metric.bmi != null) {
        week.bmiSum += Number(metric.bmi);
        week.bmiCount += 1;
      }
      if (metric.chest_cm != null) {
        week.chestSum += Number(metric.chest_cm);
        week.chestCount += 1;
      }
      if (metric.waist_cm != null) {
        week.waistSum += Number(metric.waist_cm);
        week.waistCount += 1;
      }
      if (metric.hips_cm != null) {
        week.hipsSum += Number(metric.hips_cm);
        week.hipsCount += 1;
      }
    });

    const avg = (sum, count, decimals = 1) =>
      count ? (sum / count).toFixed(decimals) : "-";
    return Object.values(byWeek)
      .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
      .map((week) => ({
        weekStart: week.weekStart,
        avgHeight: avg(week.heightSum, week.heightCount),
        avgWeight: avg(week.weightSum, week.weightCount),
        avgBmi: avg(week.bmiSum, week.bmiCount, 2),
        avgChest: avg(week.chestSum, week.chestCount),
        avgWaist: avg(week.waistSum, week.waistCount),
        avgHips: avg(week.hipsSum, week.hipsCount),
        total: week.total,
      }));
  }, [metrics]);

  const clientRoleForStatsModal = Boolean(currentUser?.roles?.includes("CLIENT"));
  const bodyMetricInsights = useMemo(
    () => buildBodyMetricInsights(metrics),
    [metrics]
  );
  const metricsSortedAscForStats = useMemo(
    () => sortedProgressMetricsAsc(metrics),
    [metrics]
  );
  const statsModalBodyMetricsHint = useMemo(() => {
    if (clientRoleForStatsModal) return null;
    if (coachOnlyView && !selectedCoachClientId) {
      return "Выберите клиента, чтобы посмотреть его замеры.";
    }
    if (currentUser?.roles?.includes("ADMIN") && !adminClientEmail.trim()) {
      return "Выберите клиента в разделе «Управление».";
    }
    return null;
  }, [
    clientRoleForStatsModal,
    coachOnlyView,
    selectedCoachClientId,
    currentUser?.roles,
    adminClientEmail,
  ]);

  async function loadCurrentUser() {
    try {
      const user = await api.me();
      setCurrentUser(user);
      return true;
    } catch (err) {
      setCurrentUser(null);
      return false;
    } finally {
      setAuthLoading(false);
    }
  }

  function resetCoachClientScope() {
    setSelectedCoachClientId("");
    setSelectedTrainingWeekday("");
    setPrograms([]);
    setMetrics([]);
    setWorkoutTodos([]);
    setTrainingDays([]);
    setCoachCommentDrafts({});
    setOpenedTodoInstructionId("");
  }

  function resetWorkspaceOnLogout() {
    resetCoachClientScope();
    setCoachClients([]);
    setTodoDrafts({});
    setCoachClientDraft({ coachId: "", clientId: "" });
    setNotificationsData({ items: [], unread_count: 0 });
    setHealth(null);
    setRoles([]);
    setUsers([]);
    setExercises([]);
    setAdminClientEmail("");
    setClientMobileTab("workouts");
    setCoachMobileTab("clients");
    setCoachProfileEditing(false);
  }

  async function loadBaseData(user = currentUser) {
    if (!user) return;
    try {
      setError("");
      const isAdmin = user.roles?.includes("ADMIN");
      const isCoach = user.roles?.includes("COACH");
      const [healthResult, rolesResult, usersResult, coachClientsResult, exercisesResult, coachesResult] =
        await Promise.all([
          api.getHealth(),
          api.getRoles(),
          isAdmin ? api.getUsers() : Promise.resolve([]),
          isCoach ? api.getMyClients() : Promise.resolve([]),
          api.getExercises(),
          isAdmin || isCoach ? api.getCoachProfiles() : Promise.resolve([]),
        ]);
      setHealth(healthResult);
      setRoles(rolesResult);
      setUsers(usersResult || []);
      setCoachClients(coachClientsResult || []);
      setExercises(exercisesResult || []);
      if (isAdmin || isCoach) {
        const list = Array.isArray(coachesResult) ? coachesResult : [];
        setPublicCoaches(list);
        setCoachCardDrafts((prev) => {
          const next = { ...prev };
          for (const coach of list) {
            const id = String(coach.id);
            if (!next[id]) {
              next[id] = emptyCoachCardDraft(coach);
            }
          }
          return next;
        });
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadClientData(user = currentUser) {
    if (!user) return;
    try {
      setError("");
      const isAdmin = user.roles.includes("ADMIN");
      const isClient = user.roles.includes("CLIENT");
      const emailTrimmed = adminClientEmail.trim();
      let query;
      if (isAdmin && emailTrimmed) {
        query = { clientEmail: emailTrimmed };
      } else if (isClient) {
        query = undefined;
      } else if (isAdmin) {
        setError("Введите электронную почту клиента");
        return;
      } else {
        return;
      }
      const [programsResult, metricsResult, trainingDaysResult, clientProfileResult] =
        await Promise.all([
          api.getPrograms(query),
          api.getMetrics(query),
          api.getTrainingDays(query),
          isClient && !isAdmin ? api.getMyClientProfile() : Promise.resolve(null),
        ]);
      const todosResult = await api.getWorkoutTodos(query);
      setPrograms(programsResult);
      setMetrics(metricsResult);
      setTrainingDays(trainingDaysResult);
      setWorkoutTodos(todosResult);
      if (clientProfileResult) {
        setClientProfile(clientProfileResult);
        setClientProfileDraft({
          firstName: clientProfileResult.firstName || "",
          lastName: clientProfileResult.lastName || "",
          birthDate: clientProfileResult.birthDate
            ? String(clientProfileResult.birthDate).slice(0, 10)
            : "",
          trainingGoal: clientProfileResult.trainingGoal || "",
          heightCm:
            clientProfileResult.heightCm != null ? String(clientProfileResult.heightCm) : "",
          weightKg:
            clientProfileResult.weightKg != null ? String(clientProfileResult.weightKg) : "",
          photoFile: null,
        });
      }
      if (trainingDaysResult.length > 0) {
        setSelectedTrainingWeekday(String(trainingDaysResult[0].weekday_code));
      } else {
        setSelectedTrainingWeekday("");
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveClientProfile(e) {
    e.preventDefault();
    if (!currentUser?.roles?.includes("CLIENT")) return;
    try {
      setError("");
      setClientProfileSaving(true);
      const formData = new FormData();
      formData.append("firstName", clientProfileDraft.firstName || "");
      formData.append("lastName", clientProfileDraft.lastName || "");
      formData.append("birthDate", String(clientProfileDraft.birthDate || "").slice(0, 10));
      formData.append("trainingGoal", clientProfileDraft.trainingGoal || "");
      // Только изменённые: иначе старое значение из открытой формы стало бы новым замером.
      for (const field of ["heightCm", "weightKg"]) {
        const value = clientProfileDraft[field];
        if (value && Number(value) !== clientProfile?.[field]) formData.append(field, value);
      }
      if (clientProfileDraft.photoFile) {
        formData.append("photo", clientProfileDraft.photoFile);
      }
      const updated = await api.updateMyClientProfile(formData);
      setClientProfile(updated);
      setClientProfileDraft({
        firstName: updated.firstName || "",
        lastName: updated.lastName || "",
        birthDate: updated.birthDate ? String(updated.birthDate).slice(0, 10) : "",
        trainingGoal: updated.trainingGoal || "",
        heightCm: updated.heightCm != null ? String(updated.heightCm) : "",
        weightKg: updated.weightKg != null ? String(updated.weightKg) : "",
        photoFile: null,
      });
      setCurrentUser((prev) =>
        prev
          ? {
              ...prev,
              firstName: updated.firstName || prev.firstName,
              lastName: updated.lastName || prev.lastName,
              birthDate: updated.birthDate || prev.birthDate,
            }
          : prev
      );
      // Рост и вес из профиля попадают в замеры: обновляем «Прогресс» и статистику.
      setMetrics(await api.getMetrics());
    } catch (err) {
      setError(err.message);
    } finally {
      setClientProfileSaving(false);
    }
  }

  async function loadCoachClientData(clientIdFromCoach) {
    try {
      setError("");
      const [programsResult, metricsResult, trainingDaysResult] = await Promise.all([
        api.getPrograms(clientIdFromCoach),
        api.getMetrics(clientIdFromCoach),
        api.getTrainingDays(clientIdFromCoach),
      ]);
      const todosResult = await api.getWorkoutTodos(clientIdFromCoach);
      setPrograms(programsResult);
      setMetrics(metricsResult);
      setTrainingDays(trainingDaysResult);
      setWorkoutTodos(todosResult);
      if (trainingDaysResult.length > 0) {
        setSelectedTrainingWeekday(String(trainingDaysResult[0].weekday_code));
      } else {
        setSelectedTrainingWeekday("");
      }
      setSelectedCoachClientId(String(clientIdFromCoach));
      setCoachCommentDrafts(coachCommentDraftsFromTodos(todosResult));
      setOpenedTodoInstructionId("");
    } catch (err) {
      setError(err.message);
    }
  }

  function closeCoachClientData() {
    resetCoachClientScope();
    setCoachMobileTab("clients");
  }

  async function handleCoachClientToggle(clientIdFromCoach) {
    if (String(selectedCoachClientId) === String(clientIdFromCoach)) {
      closeCoachClientData();
      return;
    }
    await loadCoachClientData(clientIdFromCoach);
    setCoachWorkspaceTab("client");
    setCoachMobileTab("workspace");
  }

  /** Добавляет упражнение на каждый выбранный день; возвращает дни, на которые добавить не удалось. */
  async function handleCoachAssignExercise({ weekdays, ...exercise }) {
    const clientId = selectedCoachClientId;
    const failedDays = [];
    let error = "";
    for (const plannedWeekday of weekdays) {
      try {
        await api.createWorkoutTodo({
          ...exercise,
          clientId: Number(clientId),
          plannedWeekday,
          validFrom: coachRecurringTodoValidFrom(selectedCalendarDate, plannedWeekday),
          description: null,
        });
      } catch (err) {
        failedDays.push(plannedWeekday);
        error = err.message;
      }
    }
    if (failedDays.length < weekdays.length) await loadCoachClientData(clientId);
    return { failedDays, error };
  }

  async function handleDeleteWorkoutTodo(todoId) {
    try {
      setError("");
      const isConfirmed = await confirmAction({
        title: "Удалить упражнение из плана?",
        text: "Клиент больше не увидит его в этот день. Отменить удаление нельзя.",
        confirmLabel: "Удалить упражнение",
        danger: true,
      });
      if (!isConfirmed) return;
      await api.deleteWorkoutTodo(Number(todoId));
      if (selectedCoachClientId) {
        await loadCoachClientData(selectedCoachClientId);
      } else if (currentUser.roles.includes("ADMIN")) {
        await loadClientData();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleNewTrainingDay(weekdayCode) {
    const code = Number(weekdayCode);
    if (!Number.isInteger(code) || code < 1 || code > 7) return;
    if (trainingDays.some((day) => Number(day.weekday_code) === code)) return;
    setNewTrainingDays((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code].sort((a, b) => a - b)
    );
  }

  async function handleAddTrainingDay(e) {
    e.preventDefault();
    try {
      setError("");
      const codes = [...new Set(newTrainingDays.map(Number))].filter(
        (code) => Number.isInteger(code) && code >= 1 && code <= 7
      );
      if (codes.length === 0) {
        setError("Выберите хотя бы один день тренировки");
        return;
      }
      const existing = new Set(trainingDays.map((day) => Number(day.weekday_code)));
      const toAdd = codes.filter((code) => !existing.has(code));
      if (toAdd.length === 0) {
        setError("Выбранные дни уже добавлены");
        return;
      }
      for (const code of toAdd) {
        await api.createTrainingDay(code);
      }
      setNewTrainingDays([]);
      await loadClientData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteTrainingDay(trainingDayId) {
    try {
      setError("");
      await api.deleteTrainingDay(trainingDayId);
      await loadClientData();
    } catch (err) {
      setError(err.message);
    }
  }

  function goToMonth(offset) {
    setCalendarCursor(
      (prevDate) => new Date(prevDate.getFullYear(), prevDate.getMonth() + offset, 1)
    );
  }

  function selectCalendarDate(date) {
    setSelectedCalendarDate(date);
    const weekday = isoWeekdayCodeFromDate(date);
    if (weekday == null) return;
    setSelectedTrainingWeekday(String(weekday));
  }

  /** result — что записать (из экрана тренировки); без него берём поля карточки. Вернёт true, если сохранено. */
  async function handleCompleteTodo(todoId, result) {
    try {
      setError("");
      const todo = workoutTodos.find((item) => String(item.id) === String(todoId));
      if (currentUser.roles.includes("CLIENT") && !clientCanCompleteTodoOnDate(todo, selectedCalendarDate)) {
        setError(
          isLocalCalendarDateAfterToday(selectedCalendarDate)
            ? "Тренировку нельзя отметить заранее. Выберите сегодня или прошедший день."
            : "Упражнение назначено на другой день."
        );
        return false;
      }
      const draft = todoDrafts[todoId] || {};
      const allowsWeight = exerciseAllowsExternalWeight({
        load_type: todo?.exercise_load_type,
        muscle_group: todo?.exercise_muscle_group,
      });
      await api.completeWorkoutTodo(todoId, {
        isCompleted: true,
        sessionDate: localIsoDate(selectedCalendarDate),
        ...(result || {
          actualWeightKg:
            allowsWeight && draft.actualWeightKg ? Number(draft.actualWeightKg) : null,
          actualSets: draft.actualSets ? Number(draft.actualSets) : null,
          actualReps: draft.actualReps ? Number(draft.actualReps) : null,
        }),
      });
      setTodoDrafts((drafts) => ({ ...drafts, [todoId]: undefined }));
      await loadClientData();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  async function handleSaveCoachComment(todoId) {
    try {
      setError("");
      const draftComment = coachCommentDrafts[todoId];
      await api.setWorkoutTodoCoachComment(todoId, {
        coachComment: draftComment || "",
      });
      await loadCoachClientData(selectedCoachClientId);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssignRole(userId) {
    try {
      setError("");
      if (currentUser?.id != null && String(userId) === String(currentUser.id)) {
        setError("Нельзя изменить свою роль");
        return;
      }
      const roleCode = roleDrafts[userId];
      if (!roleCode) {
        setError("Выберите роль для назначения");
        return;
      }
      if (
        !window.confirm(
          "Сменить роль? Сотрудничества и заявки пользователя в прежней роли будут закрыты, вернуть их нельзя."
        )
      ) {
        return;
      }
      await api.assignUserRole(userId, roleCode);
      await loadBaseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssignClientToCoach(e) {
    e.preventDefault();
    try {
      setError("");
      if (!coachClientDraft.coachId || !coachClientDraft.clientId) {
        setError("Выберите тренера и клиента");
        return;
      }
      await api.assignClientToCoach(
        Number(coachClientDraft.coachId),
        Number(coachClientDraft.clientId)
      );
      setCoachClientDraft({ coachId: "", clientId: "" });
      await loadBaseData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteProgram(programId) {
    try {
      setError("");
      const isConfirmed = await confirmAction({
        title: "Удалить программу?",
        text: "Программа и её упражнения пропадут у клиента. Это действие нельзя отменить.",
        confirmLabel: "Удалить программу",
        danger: true,
      });
      if (!isConfirmed) return;
      await api.deleteProgram(Number(programId));
      await loadCoachClientData(selectedCoachClientId);
    } catch (err) {
      setError(err.message);
    }
  }

  function toggleCoachPanel(panelKey) {
    setCoachPanelsOpen((prevState) => ({
      ...prevState,
      [panelKey]: !prevState[panelKey],
    }));
  }

  function renderCoachArrowToggle(panelKey, label) {
    const isOpen = Boolean(coachPanelsOpen[panelKey]);
    return (
      <button
        type="button"
        className="toggle-arrow-btn"
        onClick={() => toggleCoachPanel(panelKey)}
        title={`${isOpen ? "Скрыть" : "Показать"}: ${label}`}
        aria-label={`${isOpen ? "Скрыть" : "Показать"}: ${label}`}
      >
        <span>{label}</span>
      </button>
    );
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    try {
      setError("");
      const payload =
        authMode === "register"
          ? {
              email: authForm.email,
              password: authForm.password,
              firstName: authForm.firstName,
              lastName: authForm.lastName,
              accountType: authForm.accountType,
            }
          : { email: authForm.email, password: authForm.password };
      const result =
        authMode === "register" ? await api.register(payload) : await api.login(payload);
      setCurrentUser(result.user);
      setAuthForm({
        email: "",
        password: "",
        firstName: "",
        lastName: "",
        accountType: "client",
      });
    } catch (err) {
      setError(err.message);
    }
  }

  function handleLogout() {
    detachPushFromUser()
      .catch(() => null)
      .then(() => api.logout())
      .catch(() => null)
      .finally(() => {
        resetWorkspaceOnLogout();
        setCurrentUser(null);
        setMobileNavOpen(false);
        setSettingsModalOpen(false);
        setExerciseLibraryModalOpen(false);
        setStatsModalOpen(false);
        setNotificationsModalOpen(false);
      });
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!currentUser) return;
    try {
      setSettingsSaving(true);
      setError("");
      if (
        settingsDraft.newPassword.trim() &&
        settingsDraft.newPassword !== settingsDraft.confirmPassword
      ) {
        setError("Пароли не совпадают");
        setSettingsSaving(false);
        return;
      }
      const isClient = currentUser.roles.includes("CLIENT");
      const payload = {
        email: settingsDraft.email.trim(),
      };
      if (!isClient) {
        payload.firstName = settingsDraft.firstName.trim();
        payload.lastName = settingsDraft.lastName.trim();
      } else {
        // Имя/дата — в карточке профиля; в аккаунте только email/пароль.
        payload.firstName = currentUser.firstName || settingsDraft.firstName.trim();
        payload.lastName = currentUser.lastName || settingsDraft.lastName.trim();
        if (currentUser.birthDate) {
          payload.birthDate = String(currentUser.birthDate).slice(0, 10);
        }
      }
      if (settingsDraft.newPassword.trim()) {
        payload.newPassword = settingsDraft.newPassword;
      }
      if (settingsNeedsPassword && settingsDraft.currentPassword) {
        payload.currentPassword = settingsDraft.currentPassword;
      }
      const updated = await api.patchMe(payload);
      setCurrentUser(updated);
      setSettingsDraft((prev) => ({ ...prev, currentPassword: "", newPassword: "", confirmPassword: "" }));
      if (currentUser.roles.includes("CLIENT")) {
        await loadClientData();
      }
      setSettingsModalOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSettingsSaving(false);
    }
  }

  function openSettingsModal() {
    setShowSettingsPassword(false);
    setSettingsModalOpen(true);
    setError("");
  }

  function openStatsModal() {
    setStatsModalOpen(true);
    setError("");
  }

  async function openNotificationsModal() {
    setNotificationsModalOpen(true);
    setError("");
    try {
      let data = await api.getNotifications();
      setNotificationsData({
        items: Array.isArray(data?.items) ? data.items : [],
        unread_count: Number(data?.unread_count) || 0,
      });
      if (Number(data?.unread_count) > 0) {
        await api.markNotificationsReadAll();
        data = await api.getNotifications();
        setNotificationsData({
          items: Array.isArray(data?.items) ? data.items : [],
          unread_count: Number(data?.unread_count) || 0,
        });
      }
    } catch {
      setNotificationsData({ items: [], unread_count: 0 });
    }
  }

  useEffect(() => {
    loadCurrentUser();
    api
      .getGoogleOAuthStatus()
      .then((data) => setGoogleOAuthEnabled(Boolean(data?.enabled)))
      .catch(() => setGoogleOAuthEnabled(false));
    api
      .getCoachProfiles()
      .then((list) => setPublicCoaches(Array.isArray(list) ? list : []))
      .catch(() => setPublicCoaches([]));
  }, []);

  async function handleSaveCoachCard(coachId) {
    const id = String(coachId);
    const draft = coachCardDrafts[id];
    if (!draft) return;
    try {
      setError("");
      setCoachCardSavingId(id);
      const formData = new FormData();
      formData.append("firstName", draft.firstName || "");
      formData.append("lastName", draft.lastName || "");
      formData.append("ageYears", draft.ageYears || "");
      formData.append("achievements", draft.achievements || "");
      if (draft.photoFile) {
        formData.append("photo", draft.photoFile);
      }
      const updated = await api.updateCoachProfile(coachId, formData);
      setPublicCoaches((prev) => {
        const exists = prev.some((c) => Number(c.id) === Number(coachId));
        if (exists) {
          return prev.map((c) => (Number(c.id) === Number(coachId) ? { ...c, ...updated } : c));
        }
        return [...prev, updated];
      });
      setCoachCardDrafts((prev) => ({
        ...prev,
        [id]: emptyCoachCardDraft(updated),
      }));
      if (currentUser && Number(currentUser.id) === Number(coachId)) {
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                firstName: updated.firstName || prev.firstName,
                lastName: updated.lastName || prev.lastName,
              }
            : prev
        );
        setCoachProfileEditing(false);
      }
      return updated;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setCoachCardSavingId("");
    }
  }

  function openAdminCoachDetail(coach) {
    const id = String(coach.id);
    setAdminCoachDetailId(id);
    setCoachCardDrafts((prev) => ({
      ...prev,
      [id]: prev[id] || emptyCoachCardDraft(coach),
    }));
    setError("");
  }

  function cancelCoachProfileEdit() {
    const coachId = currentUser?.id;
    if (coachId == null) {
      setCoachProfileEditing(false);
      return;
    }
    const coach =
      publicCoaches.find((c) => Number(c.id) === Number(coachId)) || {
        id: coachId,
        firstName: currentUser.firstName,
        lastName: currentUser.lastName,
        ageYears: null,
        achievements: "",
      };
    setCoachCardDrafts((prev) => ({
      ...prev,
      [String(coachId)]: emptyCoachCardDraft(coach),
    }));
    setCoachProfileEditing(false);
  }

  function updateCoachCardDraft(coachId, patch) {
    const id = String(coachId);
    setCoachCardDrafts((prev) => {
      const coach = publicCoaches.find((c) => String(c.id) === id) || {};
      const current = prev[id] || emptyCoachCardDraft(coach);
      return { ...prev, [id]: { ...current, ...patch } };
    });
  }

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const params = new URLSearchParams(window.location.search);
    const oauth = params.get("oauth");
    const oauthCalendar = params.get("oauth_calendar");
    if (!oauth && !oauthCalendar) return undefined;
    if (oauth === "success") {
      loadCurrentUser();
      setError("");
    } else if (oauth === "error") {
      setError(oauthErrorText(params.get("message"), "Не удалось войти через Google. Попробуйте ещё раз"));
    }
    if (oauthCalendar === "success") {
      setError("");
      setCoachMobileTab("notes");
    } else if (oauthCalendar === "error") {
      setError(oauthErrorText(params.get("message"), "Не удалось подключить Google Календарь. Попробуйте ещё раз"));
      setCoachMobileTab("notes");
    }
    params.delete("oauth");
    params.delete("oauth_calendar");
    params.delete("message");
    const next = params.toString();
    const cleanUrl = `${window.location.pathname}${next ? `?${next}` : ""}${window.location.hash || ""}`;
    window.history.replaceState({}, "", cleanUrl);
    return undefined;
  }, []);

  async function loadClientAccess() {
    try {
      const data = await api.getMyAccess();
      setClientAccess({ ...NO_CLIENT_ACCESS, ...(data?.features || {}) });
    } catch {
      setClientAccess(NO_CLIENT_ACCESS);
    }
  }

  const userIsClient = Boolean(currentUser?.roles?.includes("CLIENT"));
  // Непрочитанное в чате: пока открыт раздел «Чат», счётчик обновляет он сам.
  const [chatUnread, setChatUnread] = useState(0);
  const [chatHasMessages, setChatHasMessages] = useState(false);
  const [chatOpenPeerId, setChatOpenPeerId] = useState(null);
  const clearChatOpenPeer = useCallback(() => setChatOpenPeerId(null), []);
  const userHasChat = userIsClient || Boolean(currentUser?.roles?.includes("COACH"));
  useEffect(() => {
    if (!currentUser?.id || !userHasChat) {
      setChatUnread(0);
      setChatHasMessages(false);
      return undefined;
    }
    let cancelled = false;
    async function poll() {
      if (document.hidden) return;
      try {
        const data = await api.getChatUnread();
        if (cancelled) return;
        setChatUnread(data.count);
        setChatHasMessages(data.hasMessages);
      } catch {
        /* счётчик не ломает интерфейс */
      }
    }
    poll();
    const timer = setInterval(poll, 20000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [currentUser?.id, userHasChat]);
  useEffect(() => {
    if (!currentUser?.id || !userIsClient) {
      setClientAccess(NO_CLIENT_ACCESS);
      return;
    }
    loadClientAccess();
  }, [currentUser?.id, userIsClient]);

  useEffect(() => {
    if (currentUser?.id) attachPushToUser().catch(() => {});
  }, [currentUser?.id]);

  useEffect(() => {
    const wantsNotifications =
      Boolean(currentUser?.roles?.includes("CLIENT")) ||
      Boolean(currentUser?.roles?.includes("COACH")) ||
      Boolean(currentUser?.roles?.includes("ADMIN"));
    if (!wantsNotifications) {
      setNotificationsData({ items: [], unread_count: 0 });
      return undefined;
    }
    let cancelled = false;
    async function pollNotifications() {
      try {
        const data = await api.getNotifications();
        if (!cancelled && data) {
          setNotificationsData({
            items: Array.isArray(data.items) ? data.items : [],
            unread_count: Number(data.unread_count) || 0,
          });
        }
      } catch {
        /* колокольчик не ломает интерфейс */
      }
    }
    pollNotifications();
    const timer = setInterval(pollNotifications, 45000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    currentUser?.id,
    currentUser?.roles?.includes("CLIENT"),
    currentUser?.roles?.includes("COACH"),
    currentUser?.roles?.includes("ADMIN"),
  ]);

  useEffect(() => {
    if (!currentUser) return;

    resetCoachClientScope();

    const user = currentUser;
    loadBaseData(user);
    if (user.roles.includes("CLIENT")) {
      loadClientData(user);
    }

    const showStatsModal =
      user.roles.includes("CLIENT") &&
      !user.roles.includes("COACH") &&
      !user.roles.includes("ADMIN");
    if (!showStatsModal) {
      setStatsModalOpen(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const syncLayout = () => setIsCompactLayout(mq.matches);
    syncLayout();
    mq.addEventListener("change", syncLayout);
    return () => mq.removeEventListener("change", syncLayout);
  }, []);

  useEffect(() => {
    if (!isCompactLayout) setMobileNavOpen(false);
  }, [isCompactLayout]);

  useEffect(() => {
    if (clientMobileTab === "metrics") {
      setClientMobileTab("profile");
    }
  }, [clientMobileTab]);

  useEffect(() => {
    if (!settingsModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setSettingsModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsModalOpen]);

  useEffect(() => {
    if (!statsModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setStatsModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [statsModalOpen]);

  useEffect(() => {
    if (!notificationsModalOpen) return;
    function onKeyDown(e) {
      if (e.key === "Escape") setNotificationsModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [notificationsModalOpen]);

  useEffect(() => {
    if (!settingsModalOpen || !currentUser) return;
    setSettingsDraft({
      firstName: currentUser.firstName || "",
      lastName: currentUser.lastName || "",
      email: currentUser.email || "",
      birthDate: currentUser.birthDate ? String(currentUser.birthDate).slice(0, 10) : "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  }, [settingsModalOpen, currentUser?.id, currentUser?.birthDate]);

  useEffect(() => {
    if (!currentUser?.roles?.includes("ADMIN") || adminMobileTab !== "profile") return;
    setShowSettingsPassword(false);
    setSettingsDraft({
      firstName: currentUser.firstName || "",
      lastName: currentUser.lastName || "",
      email: currentUser.email || "",
      birthDate: currentUser.birthDate ? String(currentUser.birthDate).slice(0, 10) : "",
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    });
  }, [
    adminMobileTab,
    currentUser?.id,
    currentUser?.firstName,
    currentUser?.lastName,
    currentUser?.email,
    currentUser?.birthDate,
  ]);

  function renderSettingsModal() {
    if (!settingsModalOpen) return null;
    const closeModal = () => setSettingsModalOpen(false);
    const loggedIn = Boolean(currentUser);
    const clientRole = Boolean(currentUser?.roles?.includes("CLIENT"));

    return (
      <div className="settings-modal-root" role="presentation">
        <div
          className="settings-modal-backdrop"
          role="presentation"
          onClick={closeModal}
        />
        <div
          className="settings-modal-dialog card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
        >
          <div className="settings-modal-head">
            <h2 id="settings-modal-title">Настройки</h2>
            <button
              type="button"
              className="settings-modal-close"
              aria-label="Закрыть"
              onClick={closeModal}
            >
              ×
            </button>
          </div>
          <div className="settings-modal-body">
            {!loggedIn ? (
              <p className="muted">
                Войдите, чтобы изменить личные данные.
              </p>
            ) : (
              <form className="form settings-profile-form" onSubmit={handleSaveProfile}>
                {!clientRole ? (
                  <>
                    <label className="form-field">
                      <span>Имя</span>
                      <input
                        value={settingsDraft.firstName}
                        autoComplete="given-name"
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, firstName: e.target.value })
                        }
                      />
                    </label>
                    <label className="form-field">
                      <span>Фамилия</span>
                      <input
                        value={settingsDraft.lastName}
                        autoComplete="family-name"
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, lastName: e.target.value })
                        }
                      />
                    </label>
                  </>
                ) : null}
                <label className="form-field">
                  <span>Электронная почта</span>
                  <input
                    type="email"
                    value={settingsDraft.email}
                    autoComplete="email"
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, email: e.target.value })
                    }
                  />
                </label>
                <p className="label settings-password-heading">Смена пароля</p>
                <label className="form-field">
                  <span>Новый пароль</span>
                  <div className="password-field">
                    <input
                      type={showSettingsPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={settingsDraft.newPassword}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, newPassword: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowSettingsPassword((prev) => !prev)}
                      aria-label={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                      title={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                    >
                      <IconEye />
                    </button>
                  </div>
                </label>
                <label className="form-field">
                  <span>Повторите новый пароль</span>
                  <div className="password-field">
                    <input
                      type={showSettingsPassword ? "text" : "password"}
                      autoComplete="new-password"
                      value={settingsDraft.confirmPassword}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, confirmPassword: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowSettingsPassword((prev) => !prev)}
                      aria-label={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                      title={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                    >
                      <IconEye />
                    </button>
                  </div>
                </label>
                {settingsNeedsPassword ? (
                  <label className="form-field">
                    <span>Текущий пароль</span>
                    <input
                      type={showSettingsPassword ? "text" : "password"}
                      autoComplete="current-password"
                      value={settingsDraft.currentPassword}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, currentPassword: e.target.value })
                      }
                    />
                    <small className="muted">
                      {currentUser.hasGoogle
                        ? "Нужен для смены почты или пароля. Если пароля нет, войдите через Google заново и сохраните в течение 10 минут."
                        : "Нужен для смены почты или пароля."}
                    </small>
                  </label>
                ) : null}
                <button type="submit" disabled={settingsSaving}>
                  {settingsSaving ? "Сохранение…" : "Сохранить"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  function renderNotificationsModal() {
    if (!notificationsModalOpen) return null;
    const closeModal = () => setNotificationsModalOpen(false);
    const items = notificationsData.items || [];
    return (
      <div className="settings-modal-root" role="presentation">
        <div
          className="settings-modal-backdrop"
          role="presentation"
          onClick={closeModal}
        />
        <div
          className="settings-modal-dialog card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="notifications-modal-title"
        >
          <div className="settings-modal-head">
            <h2 id="notifications-modal-title">Уведомления</h2>
            <button
              type="button"
              className="settings-modal-close settings-modal-close--danger"
              aria-label="Закрыть"
              onClick={closeModal}
            >
              ×
            </button>
          </div>
          <div className="settings-modal-body notifications-modal-body">
            <PushToggle />
            {items.length === 0 ? (
              <p className="muted">Уведомлений пока нет.</p>
            ) : (
              <ul className="notifications-modal-list">
                {items.map((n) => (
                  <li key={n.id} className="notifications-modal-item">
                    <p className="notifications-modal-text">{n.body}</p>
                    <p className="muted notifications-modal-date">
                      {n.created_at
                        ? new Date(n.created_at).toLocaleString("ru-RU", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div className="app app--auth">
        <a className="skip-link" href="#main-content">
          Перейти к содержимому
        </a>
        <main className="app-main app-main--narrow" id="main-content">
          <BrandMark size="hero" showText={false} />
          <div className="auth-shell" role="status" aria-live="polite">
            <p className="auth-loading">
              <span className="auth-loading__spinner" aria-hidden="true" />
              Загрузка…
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (!currentUser) {
    // Переход между лендингом и формами — с записью в историю браузера.
    const openPublicRoute = (route, accountType) => {
      setError("");
      if (accountType) setAuthForm((prev) => ({ ...prev, accountType }));
      if (route !== "landing") setAuthMode(route);
      setPublicRoute(route);
      const url = route === "landing" ? "/" : `/${route}`;
      if (window.location.pathname !== url) window.history.pushState(null, "", url);
      window.scrollTo(0, 0);
    };

    if (publicRoute === "landing") {
      return (
        <Landing
          onRegister={(accountType) => openPublicRoute("register", accountType)}
          onLogin={() => openPublicRoute("login")}
        />
      );
    }

    return (
      <div className="app app--auth">
        <a className="skip-link" href="#main-content">
          Перейти к содержимому
        </a>
        <main className="app-main app-main--narrow" id="main-content">
          <a
            href="/"
            className="auth-home-link"
            aria-label="О приложении Fitnes Guru"
            onClick={(e) => {
              e.preventDefault();
              openPublicRoute("landing");
            }}
          >
            <BrandMark size="hero" showText={false} />
          </a>
          <div className="auth-shell">
            {authMode === "register" ? (
              <>
                <h2>Создать аккаунт</h2>
                <div className="segmented-tabs account-type-switch" role="radiogroup" aria-label="Тип аккаунта">
                  {[
                    { id: "client", label: "Я клиент" },
                    { id: "coach", label: "Я тренер" },
                  ].map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={authForm.accountType === option.id}
                      className={`segmented-tab agg-seg${authForm.accountType === option.id ? " is-active" : ""}`}
                      onClick={() => setAuthForm({ ...authForm, accountType: option.id })}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            {error ? (
              <div className="error-box auth-error" role="alert">
                {error}
              </div>
            ) : null}
            <form className="form" onSubmit={handleAuthSubmit} noValidate={false}>
              <label className="form-field">
                <span>Электронная почта</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  inputMode="email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </label>
              <label className="form-field">
                <span>Пароль</span>
                <div className="password-field">
                  <input
                    type={showAuthPassword ? "text" : "password"}
                    name="password"
                    autoComplete={authMode === "register" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowAuthPassword((prevState) => !prevState)}
                    aria-label={showAuthPassword ? "Скрыть пароль" : "Показать пароль"}
                    title={showAuthPassword ? "Скрыть пароль" : "Показать пароль"}
                  >
                    <IconEye />
                  </button>
                </div>
              </label>
              {authMode === "register" ? (
                <>
                  <label className="form-field">
                    <span>Имя</span>
                    <input
                      name="firstName"
                      autoComplete="given-name"
                      required
                      value={authForm.firstName}
                      onChange={(e) =>
                        setAuthForm({ ...authForm, firstName: e.target.value })
                      }
                    />
                  </label>
                  <label className="form-field">
                    <span>Фамилия</span>
                    <input
                      name="lastName"
                      autoComplete="family-name"
                      required
                      value={authForm.lastName}
                      onChange={(e) =>
                        setAuthForm({ ...authForm, lastName: e.target.value })
                      }
                    />
                  </label>
                </>
              ) : null}
              <div className="auth-actions">
                <button type="submit">
                  {authMode === "register" ? "Зарегистрироваться" : "Войти"}
                </button>
                {googleOAuthEnabled ? (
                  <>
                    <p className="muted auth-divider">или</p>
                    <a className="google-oauth-btn" href={api.googleOAuthStartUrl()}>
                      Войти через Google
                    </a>
                  </>
                ) : null}
              </div>
            </form>
            <button
              type="button"
              className="link-btn auth-switch"
              onClick={() => openPublicRoute(authMode === "register" ? "login" : "register")}
            >
              {authMode === "register"
                ? "Уже есть аккаунт? Войти"
                : "Нет аккаунта? Зарегистрироваться"}
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isClientRole = currentUser.roles.includes("CLIENT");
  const useMainSingleColumnLayout =
    coachOnlyView ||
    isClientRole ||
    (currentUser.roles.includes("ADMIN") && !currentUser.roles.includes("CLIENT"));
  const metricsSectionExpanded =
    (!currentUser.roles.includes("COACH") && !currentUser.roles.includes("CLIENT")) ||
    coachPanelsOpen.metrics ||
    currentUser.roles.includes("COACH");

  const isAdminConsoleView =
    currentUser.roles.includes("ADMIN") && !coachOnlyView;
  const clientOnProfile = isClientRole && clientMobileTab === "profile";
  const clientOnCalendar = isClientRole && clientMobileTab === "calendar";
  const clientOnProgress = isClientRole && clientMobileTab === "progress";
  const clientOnCoaches = isClientRole && clientMobileTab === "coaches";
  const coachOnProfile = coachOnlyView && coachMobileTab === "profile";
  const coachOnNotes = coachOnlyView && coachMobileTab === "notes";
  const coachOnCard = coachOnlyView && coachMobileTab === "card";
  // Прежняя переписка остаётся доступной и после завершения сотрудничества.
  const clientHasChat = isClientRole && (clientAccess.chat || chatHasMessages);
  const onChat = (clientHasChat && clientMobileTab === "chat") || (coachOnlyView && coachMobileTab === "chat");
  const adminOnModeration = isAdminConsoleView && adminMobileTab === "moderation";
  const adminOnUsers = isAdminConsoleView && adminMobileTab === "users";
  const adminOnOps = isAdminConsoleView && adminMobileTab === "ops";
  const adminOnProfile = isAdminConsoleView && adminMobileTab === "profile";
  const showProfileSection = clientOnProfile || adminOnProfile;
  const showClientCalendarSection = clientOnCalendar;
  const showClientProgressSection = clientOnProgress;
  const showCoachProfilePane = coachOnProfile;
  const showCoachNotesSection = coachOnNotes;
  const showAdminPanel = adminOnUsers || adminOnOps;
  const showAdminClientWorkspace =
    isAdminConsoleView && Boolean(adminLoadedClientUser) && !adminOnProfile && !adminOnModeration;
  const showMainWorkspaceCard =
    (!isAdminConsoleView && !coachOnCard && !clientOnCoaches && !onChat) || showAdminClientWorkspace || adminOnProfile;

  const showProgramsSection =
    !showProfileSection &&
    !currentUser.roles.includes("COACH") &&
    !currentUser.roles.includes("ADMIN") &&
    !isClientRole &&
    (clientMobileTab === "programs" || clientMobileTab === "workouts");

  const showMetricsSection =
    !showProfileSection &&
    !isClientRole &&
    !currentUser.roles.includes("ADMIN") &&
    metricsSectionExpanded &&
    !(
      coachOnlyView &&
      (coachMobileTab === "clients" ||
        coachMobileTab === "profile" ||
        coachMobileTab === "notes")
    ) &&
    (coachOnlyView
      ? coachMobileTab === "workspace" &&
        Boolean(selectedCoachClientId) &&
        coachWorkspaceTab === "metrics"
      : clientMobileTab === "workouts" || clientMobileTab === "programs");

  const staffCompactUi = isCompactLayout;
  const coachDesktopSplit = coachOnlyView && !staffCompactUi;
  const showWorkoutsSection =
    !showProfileSection &&
    !(
      coachOnlyView &&
      (coachMobileTab === "profile" || coachMobileTab === "notes" || coachMobileTab === "card")
    ) &&
    !(coachOnlyView && staffCompactUi && coachMobileTab === "clients") &&
    (coachOnlyView
      ? Boolean(selectedCoachClientId) &&
        (coachDesktopSplit || coachMobileTab === "workspace") &&
        (coachWorkspaceTab === "schedule" || coachWorkspaceTab === "client")
      : isClientRole
        ? clientMobileTab === "workouts"
        : clientMobileTab === "workouts");

  const showNutritionSection =
    isClientRole &&
    !showProfileSection &&
    clientMobileTab === "nutrition" &&
    Boolean(clientAccess.nutrition);

  const showCoachClientsPane =
    !coachOnProfile &&
    !coachOnNotes &&
    (!coachOnlyView || coachDesktopSplit || coachMobileTab === "clients");
  const showCoachWorkspacePane =
    !coachOnProfile &&
    !coachOnNotes &&
    (!coachOnlyView ||
      (coachDesktopSplit && Boolean(selectedCoachClientId)) ||
      coachMobileTab === "workspace");

  function scrollToSection(sectionId) {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setMobileNavOpen(false);
  }

  const todayTodos = workoutTodos.filter((todo) =>
    todoShowsOnWorkoutCalendar(todo, calendarToday, activeTrainingWeekdaySet, false)
  );
  const todayCompletedCount = todayTodos.filter((todo) =>
    todoIsCompletedOnCalendarDate(todo, calendarToday)
  ).length;
  const selectedCoachClient = coachClients.find(
    (client) => String(client.id) === String(selectedCoachClientId)
  );
  const dashboardSummaryCards = currentUser.roles.includes("ADMIN")
    ? [
        {
          title: "Сервер",
          value: health ? "Работает" : "Проверяем…",
          progressPercent: health ? 100 : 30,
        },
        {
          title: "Пользователи",
          value: users.length,
          progressPercent: Math.min(100, Math.round((users.length / 40) * 100)),
        },
        {
          title: "Упражнения",
          value: exercises.length,
          progressPercent: Math.min(100, Math.round((exercises.length / 30) * 100)),
        },
      ]
    : coachOnlyView
      ? [
          {
            title: "Мои клиенты",
            value: coachClients.length,
            progressPercent: Math.min(100, Math.round((coachClients.length / 15) * 100)),
          },
          {
            title: "Выбран клиент",
            value: selectedCoachClient ? "Да" : "Нет",
            progressPercent: selectedCoachClient ? 100 : 0,
          },
          {
            title: "Упражнений в выбранный день",
            value: selectedDateTodos.length,
            progressPercent: Math.min(100, Math.round((selectedDateTodos.length / 12) * 100)),
          },
        ]
      : [
          {
            title: "Сегодня",
            value: `${todayCompletedCount}/${todayTodos.length}`,
            subtitle: "выполнено",
            progressPercent:
              todayTodos.length === 0
                ? 0
                : Math.round((todayCompletedCount / todayTodos.length) * 100),
          },
          {
            title: "Дни тренировок",
            value: trainingDays.length,
            progressPercent: Math.min(100, Math.round((trainingDays.length / 7) * 100)),
          },
          {
            title: "Замеры",
            value: metrics.length,
            progressPercent: Math.min(100, Math.round((metrics.length / 10) * 100)),
          },
        ];

  const dashboardName =
    (currentUser.firstName && String(currentUser.firstName).trim()) ||
    currentUser.email.split("@")[0] ||
    currentUser.email;
  const weekDates = getCurrentWeekDates(selectedCalendarDate);
  const bottomNavItems = isClientRole
    ? [
        { id: "workouts", label: "Главная", icon: "home" },
        { id: "calendar", label: "Активность", icon: "calendar" },
        { id: "progress", label: "Прогресс", icon: "stats" },
        ...(clientHasChat ? [{ id: "chat", label: "Чат", icon: "chat", badge: chatUnread }] : []),
        { id: "coaches", label: "Тренеры", icon: "search" },
      ]
    : coachOnlyView
      ? [
          { id: "clients", label: "Клиенты", icon: "home", badge: coachRequestCount },
          { id: "chat", label: "Чат", icon: "chat", badge: chatUnread },
          { id: "notes", label: "Заметки", icon: "notes" },
          { id: "card", label: "Карточка", icon: "card" },
          { id: "profile", label: "Профиль", icon: "profile" },
        ]
      : isAdminConsoleView
        ? [
            { id: "users", label: "Пользователи", icon: "home" },
            { id: "moderation", label: "Модерация", icon: "notes" },
            { id: "ops", label: "Управление", icon: "manage" },
            { id: "profile", label: "Профиль", icon: "profile" },
          ]
        : [
            { id: "workouts", label: "Главная", icon: "home" },
            { id: "programs", label: "Программы", icon: "goal" },
            { id: "profile", label: "Профиль", icon: "profile" },
          ];
  const bottomNavActive = isClientRole
    ? ["workouts", "calendar", "progress", "chat", "coaches", "nutrition", "profile"].includes(
        clientMobileTab
      )
      ? clientMobileTab
      : "workouts"
    : coachOnlyView
      ? coachMobileTab === "workspace"
        ? "clients"
        : coachMobileTab
      : isAdminConsoleView
        ? adminMobileTab
        : clientMobileTab === "metrics"
          ? "programs"
          : clientMobileTab || "workouts";

  function handleBottomNavChange(tabId) {
    if (tabId === "alerts") {
      openNotificationsModal();
      return;
    }
    if (isClientRole) {
      if (tabId === "nutrition" && !clientAccess.nutrition) {
        return;
      }
      if (tabId === "metrics") {
        setClientMobileTab("progress");
        return;
      }
      setClientMobileTab(tabId === "programs" ? "workouts" : tabId);
      setMobileNavOpen(false);
      return;
    }
    if (coachOnlyView) {
      if (tabId !== "profile") {
        setCoachProfileEditing(false);
      }
      setCoachMobileTab(tabId);
      setMobileNavOpen(false);
      // На узком экране список и workspace не рядом — сбрасываем выбор.
      if (tabId === "clients" && staffCompactUi) {
        setSelectedCoachClientId("");
      }
      if (tabId === "profile") {
        window.requestAnimationFrame(() => {
          document
            .getElementById("app-section-coach-profile")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      return;
    }
    if (isAdminConsoleView) {
      setAdminMobileTab(
        tabId === "ops" || tabId === "profile" || tabId === "moderation" ? tabId : "users"
      );
      setMobileNavOpen(false);
      return;
    }
    setClientMobileTab(tabId === "programs" ? "programs" : tabId === "workouts" ? "workouts" : "profile");
  }

  function weekDayIsDone(date) {
    const dayTodos = workoutTodos.filter((todo) =>
      todoShowsOnWorkoutCalendar(todo, date, activeTrainingWeekdaySet, false)
    );
    if (dayTodos.length === 0) return false;
    return dayTodos.every((todo) => todoIsCompletedOnCalendarDate(todo, date));
  }

  function dayHasWorkout(date) {
    return workoutTodos.some((todo) =>
      todoShowsOnWorkoutCalendar(todo, date, activeTrainingWeekdaySet, false)
    );
  }

  // Ближайшая тренировка после выбранного дня (смотрим на две недели вперёд).
  let nextWorkoutTitle = "";
  for (let i = 1; i <= 14 && !nextWorkoutTitle; i += 1) {
    const d = new Date(selectedCalendarDate);
    d.setDate(d.getDate() + i);
    if (dayHasWorkout(d)) nextWorkoutTitle = dayTitle(d).toLowerCase();
  }

  const hoursBarsData = weekDates.map((date) => {
    const dayTodos = workoutTodos.filter((todo) =>
      todoShowsOnWorkoutCalendar(todo, date, activeTrainingWeekdaySet, false)
    );
    return {
      date,
      count: dayTodos.length,
      label: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][date.getDay()],
    };
  });
  const hoursBarsPeak = Math.max(1, ...hoursBarsData.map((d) => d.count));

  const showClientStatisticsUi =
    currentUser.roles.includes("CLIENT") &&
    !currentUser.roles.includes("COACH") &&
    !currentUser.roles.includes("ADMIN");
  const showCoachOrAdminProgramDelete =
    (currentUser.roles.includes("COACH") && Boolean(selectedCoachClientId)) ||
    (currentUser.roles.includes("ADMIN") && adminClientEmail.trim() !== "");
  const showNotificationsBell =
    currentUser.roles.includes("CLIENT") ||
    currentUser.roles.includes("COACH") ||
    currentUser.roles.includes("ADMIN");

  const myCoachProfile =
    coachOnlyView || currentUser.roles.includes("COACH")
      ? publicCoaches.find((c) => Number(c.id) === Number(currentUser.id)) || {
          id: currentUser.id,
          firstName: currentUser.firstName,
          lastName: currentUser.lastName,
          photoUrl: null,
          achievements: "",
          ageYears: null,
        }
      : null;
  const myCoachDraft = myCoachProfile
    ? coachCardDrafts[String(myCoachProfile.id)] || emptyCoachCardDraft(myCoachProfile)
    : null;
  const myCoachPublicName = myCoachProfile
    ? [myCoachProfile.firstName, myCoachProfile.lastName].filter(Boolean).join(" ")
    : "";
  const profileInitials = `${(currentUser.firstName || dashboardName || "?").charAt(0)}${(
    currentUser.lastName || ""
  ).charAt(0)}`.toUpperCase();
  const profileFullName = [currentUser.firstName, currentUser.lastName]
    .filter(Boolean)
    .join(" ")
    .trim() || dashboardName;

  const roleLabelsRu = {
    CLIENT: "Клиент",
    COACH: "Тренер",
    ADMIN: "Администратор",
  };

  const useClientMobileChrome = isClientRole;
  const useStaffMobileChrome = coachOnlyView || isAdminConsoleView;
  const useMobileChrome = useClientMobileChrome || useStaffMobileChrome;
  /**
   * Десктоп (≥1024 px): постоянное боковое меню вместо гамбургера и нижнего меню,
   * в шапке — заголовок раздела и уведомления, аккаунт и «Выйти» — в подвале меню.
   */
  const isDesktopShell = !isCompactLayout;
  const showBottomNav = useMobileChrome && !isDesktopShell && (staffCompactUi || useClientMobileChrome);
  const clientWorkspaceTitle =
    clientMobileTab === "calendar"
      ? "Активность"
      : clientMobileTab === "progress"
        ? "Прогресс"
        : clientMobileTab === "chat"
        ? "Чат"
        : clientMobileTab === "coaches"
        ? "Тренеры"
        : clientMobileTab === "nutrition"
          ? "Питание"
          : clientMobileTab === "profile"
            ? "Профиль"
            : clientMobileTab === "workouts"
              ? "Главная"
              : "Главная";
  const selectedCoachClientName = selectedCoachClient
    ? formatCoachClientFullName(selectedCoachClient) || selectedCoachClient.email
    : "";
  const staffWorkspaceTitle = coachOnlyView
    ? coachMobileTab === "notes"
      ? "Заметки"
      : coachMobileTab === "chat"
      ? "Чат"
      : coachMobileTab === "card"
        ? "Карточка тренера"
        : coachMobileTab === "profile"
        ? "Профиль"
        : coachMobileTab === "workspace"
          ? selectedCoachClientName || "Клиент"
          : "Клиенты"
    : isAdminConsoleView
      ? adminMobileTab === "ops"
        ? "Управление"
        : adminMobileTab === "moderation"
        ? "Модерация"
        : adminMobileTab === "profile"
          ? "Профиль"
          : "Пользователи"
      : dashboardName;
  const mobileTopTitle = useClientMobileChrome
    ? clientWorkspaceTitle
    : useStaffMobileChrome
      ? staffWorkspaceTitle
      : dashboardName;

  const navItem = (id, label, icon, active, onClick, badge) => ({ id, label, icon, active, onClick, badge });
  const desktopNavSections = isClientRole
    ? [
        {
          heading: "Тренировки",
          items: [
            navItem("workouts", "Главная", IconHome, clientMobileTab === "workouts", () => handleBottomNavChange("workouts")),
            navItem("calendar", "Активность", IconCalendar, clientMobileTab === "calendar", () => handleBottomNavChange("calendar")),
            navItem("progress", "Прогресс", IconStats, clientMobileTab === "progress", () => handleBottomNavChange("progress")),
            ...(clientAccess.nutrition
              ? [navItem("nutrition", "Питание", IconGoal, clientMobileTab === "nutrition", () => handleBottomNavChange("nutrition"))]
              : []),
          ],
        },
        {
          heading: "Тренеры",
          items: [
            ...(clientHasChat
              ? [navItem("chat", "Чат", IconChat, clientMobileTab === "chat", () => handleBottomNavChange("chat"), chatUnread)]
              : []),
            navItem("coaches", "Каталог тренеров", IconSearch, clientMobileTab === "coaches", () => handleBottomNavChange("coaches")),
          ],
        },
        {
          heading: "Аккаунт",
          items: [
            navItem("profile", "Профиль", IconProfile, clientMobileTab === "profile", () => handleBottomNavChange("profile")),
            navItem("settings", "Настройки", IconSettings, settingsModalOpen, openSettingsModal),
          ],
        },
      ]
    : coachOnlyView
      ? [
          {
            heading: "Работа",
            items: [
              navItem(
                "clients",
                "Клиенты",
                IconHome,
                coachMobileTab === "clients" || coachMobileTab === "workspace",
                () => handleBottomNavChange("clients"),
                coachRequestCount
              ),
              navItem("chat", "Чат", IconChat, coachMobileTab === "chat", () => handleBottomNavChange("chat"), chatUnread),
              navItem("notes", "Заметки", IconNotes, coachMobileTab === "notes", () => handleBottomNavChange("notes")),
              navItem("card", "Карточка и тарифы", IconIdCard, coachMobileTab === "card", () => handleBottomNavChange("card")),
            ],
          },
          {
            heading: "Инструменты",
            items: [navItem("library", "Библиотека упражнений", IconDumbbell, exerciseLibraryModalOpen, () => setExerciseLibraryModalOpen(true))],
          },
          {
            heading: "Аккаунт",
            items: [
              navItem("profile", "Профиль", IconProfile, coachMobileTab === "profile", () => handleBottomNavChange("profile")),
              navItem("settings", "Настройки", IconSettings, settingsModalOpen, openSettingsModal),
            ],
          },
        ]
      : isAdminConsoleView
        ? [
            {
              heading: "Администрирование",
              items: [
                navItem("users", "Пользователи", IconHome, adminMobileTab === "users", () => handleBottomNavChange("users")),
                navItem("moderation", "Модерация", IconNotes, adminMobileTab === "moderation", () => handleBottomNavChange("moderation")),
                navItem("ops", "Управление", IconManage, adminMobileTab === "ops", () => handleBottomNavChange("ops")),
              ],
            },
            {
              heading: "Инструменты",
              items: [navItem("library", "Библиотека упражнений", IconDumbbell, exerciseLibraryModalOpen, () => setExerciseLibraryModalOpen(true))],
            },
            {
              heading: "Аккаунт",
              items: [navItem("profile", "Профиль", IconProfile, adminMobileTab === "profile", () => handleBottomNavChange("profile"))],
            },
          ]
        : [];

  return (
    <div
      className={`app app--dashboard${
        useClientMobileChrome ? " app--client-mobile" : ""
      }${useStaffMobileChrome ? " app--staff-mobile" : ""}${
        useMobileChrome ? " app--mx" : ""
      }${isDesktopShell ? " app--desktop" : ""}`}
    >
      <a className="skip-link" href="#main-content">
        Перейти к содержимому
      </a>
      {isDesktopShell ? (
        <AppSidebar
          sections={desktopNavSections}
          user={{
            name: profileFullName,
            photoUrl: null,
            roleLabel: roleLabelsRu[currentUser.roles?.[0]] || currentUser.roles?.[0] || "",
          }}
          onLogout={handleLogout}
          onBrandClick={() => handleBottomNavChange(bottomNavItems[0].id)}
        />
      ) : null}
      <TopBar
        showMenu={useMobileChrome}
        menuOpen={mobileNavOpen}
        onMenuClick={isDesktopShell ? undefined : () => setMobileNavOpen((v) => !v)}
        onBack={
          useMobileChrome && coachOnlyView && coachMobileTab === "workspace" && selectedCoachClientId
            ? () => {
                setSelectedCoachClientId("");
                setCoachMobileTab("clients");
              }
            : undefined
        }
        desktopTitle={useMobileChrome ? mobileTopTitle : dashboardName}
        desktopSubtitle=""
        showBrandLogo={!useMobileChrome}
        rightSlot={
          <div className="dashboard-top-actions">
            {showClientStatisticsUi && !useMobileChrome ? (
              <TopBarStatsButton onClick={openStatsModal} />
            ) : null}
            {showNotificationsBell ? (
              <TopBarNotificationsButton
                unreadCount={notificationsData.unread_count}
                onClick={openNotificationsModal}
              />
            ) : null}
            {!isDesktopShell &&
            !currentUser.roles.includes("ADMIN") &&
            (!useMobileChrome || !isCompactLayout) ? (
              <TopBarSettingsButton onClick={openSettingsModal} />
            ) : null}
            {!isDesktopShell && (!useMobileChrome || !isCompactLayout) ? (
              <TopBarLogoutButton onClick={handleLogout} />
            ) : null}
          </div>
        }
      />

      {useMobileChrome && !isDesktopShell ? (
        <MobileDrawer
          open={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          title="Меню"
          footer={
            <div className="drawer-footer-user">
              <p className="drawer-footer-email">{profileFullName || currentUser.email}</p>
              {profileFullName ? <p className="muted drawer-footer-roles">{currentUser.email}</p> : null}
              {isCompactLayout ? (
                <button
                  type="button"
                  className="drawer-footer-logout btn btn--secondary"
                  onClick={() => {
                    setMobileNavOpen(false);
                    handleLogout();
                  }}
                >
                  Выйти
                </button>
              ) : null}
            </div>
          }
        >
          <nav className="drawer-nav" aria-label="Разделы">
            {useClientMobileChrome ? (
              <>
                <p className="drawer-nav-heading">Тренировки</p>
                <DrawerNavButton
                  active={clientMobileTab === "workouts"}
                  icon={<IconHome size={20} active={clientMobileTab === "workouts"} />}
                  onClick={() => handleBottomNavChange("workouts")}
                >
                  Главная
                </DrawerNavButton>
                <DrawerNavButton
                  active={clientMobileTab === "calendar"}
                  icon={<IconCalendar size={20} active={clientMobileTab === "calendar"} />}
                  onClick={() => handleBottomNavChange("calendar")}
                >
                  Активность
                </DrawerNavButton>
                <DrawerNavButton
                  active={clientMobileTab === "progress"}
                  icon={<IconStats size={20} />}
                  onClick={() => handleBottomNavChange("progress")}
                >
                  Прогресс
                </DrawerNavButton>
                {clientAccess.nutrition ? (
                  <DrawerNavButton
                    active={clientMobileTab === "nutrition"}
                    icon={<IconGoal size={20} active={clientMobileTab === "nutrition"} />}
                    onClick={() => handleBottomNavChange("nutrition")}
                  >
                    Питание
                  </DrawerNavButton>
                ) : null}
                {clientHasChat ? (
                  <DrawerNavButton
                    active={clientMobileTab === "chat"}
                    icon={<IconChat size={20} active={clientMobileTab === "chat"} />}
                    badge={chatUnread}
                    onClick={() => handleBottomNavChange("chat")}
                  >
                    Чат
                  </DrawerNavButton>
                ) : null}
                <DrawerNavButton
                  active={clientMobileTab === "coaches"}
                  icon={<IconSearch size={20} />}
                  onClick={() => handleBottomNavChange("coaches")}
                >
                  Тренеры
                </DrawerNavButton>

                <p className="drawer-nav-heading">Аккаунт</p>
                <DrawerNavButton
                  active={clientMobileTab === "profile"}
                  icon={<IconProfile size={20} active={clientMobileTab === "profile"} />}
                  onClick={() => handleBottomNavChange("profile")}
                >
                  Профиль
                </DrawerNavButton>
                <DrawerNavButton
                  icon={<IconManage size={20} />}
                  onClick={() => {
                    setMobileNavOpen(false);
                    openSettingsModal();
                  }}
                >
                  Настройки
                </DrawerNavButton>
              </>
            ) : null}

            {coachOnlyView ? (
              <>
                <p className="drawer-nav-heading">Работа</p>
                <DrawerNavButton
                  active={coachMobileTab === "clients" || coachMobileTab === "workspace"}
                  icon={
                    <IconHome
                      size={20}
                      active={coachMobileTab === "clients" || coachMobileTab === "workspace"}
                    />
                  }
                  onClick={() => handleBottomNavChange("clients")}
                >
                  Клиенты
                </DrawerNavButton>
                <DrawerNavButton
                  active={coachMobileTab === "chat"}
                  icon={<IconChat size={20} active={coachMobileTab === "chat"} />}
                  badge={chatUnread}
                  onClick={() => handleBottomNavChange("chat")}
                >
                  Чат
                </DrawerNavButton>
                <DrawerNavButton
                  active={coachMobileTab === "notes"}
                  icon={<IconNotes size={20} />}
                  onClick={() => handleBottomNavChange("notes")}
                >
                  Заметки
                </DrawerNavButton>
                <DrawerNavButton
                  active={coachMobileTab === "card"}
                  icon={<IconGoal size={20} active={coachMobileTab === "card"} />}
                  onClick={() => handleBottomNavChange("card")}
                >
                  Карточка тренера
                </DrawerNavButton>
                <p className="drawer-nav-heading">Аккаунт</p>
                <DrawerNavButton
                  active={coachMobileTab === "profile"}
                  icon={<IconProfile size={20} active={coachMobileTab === "profile"} />}
                  onClick={() => handleBottomNavChange("profile")}
                >
                  Профиль
                </DrawerNavButton>
                <DrawerNavButton
                  icon={<IconManage size={20} />}
                  onClick={() => {
                    setMobileNavOpen(false);
                    setExerciseLibraryModalOpen(true);
                  }}
                >
                  Библиотека упражнений
                </DrawerNavButton>
                <DrawerNavButton
                  icon={<IconManage size={20} />}
                  onClick={() => {
                    setMobileNavOpen(false);
                    openSettingsModal();
                  }}
                >
                  Настройки
                </DrawerNavButton>
              </>
            ) : null}

            {isAdminConsoleView ? (
              <>
                <p className="drawer-nav-heading">Консоль</p>
                <DrawerNavButton
                  active={adminMobileTab === "users"}
                  icon={<IconHome size={20} active={adminMobileTab === "users"} />}
                  onClick={() => handleBottomNavChange("users")}
                >
                  Пользователи
                </DrawerNavButton>
                <DrawerNavButton
                  active={adminMobileTab === "moderation"}
                  icon={<IconNotes size={20} />}
                  onClick={() => handleBottomNavChange("moderation")}
                >
                  Модерация
                </DrawerNavButton>
                <DrawerNavButton
                  active={adminMobileTab === "ops"}
                  icon={<IconManage size={20} active={adminMobileTab === "ops"} />}
                  onClick={() => handleBottomNavChange("ops")}
                >
                  Управление
                </DrawerNavButton>
                <p className="drawer-nav-heading">Аккаунт</p>
                <DrawerNavButton
                  active={adminMobileTab === "profile"}
                  icon={<IconProfile size={20} active={adminMobileTab === "profile"} />}
                  onClick={() => handleBottomNavChange("profile")}
                >
                  Профиль
                </DrawerNavButton>
                <DrawerNavButton
                  icon={<IconManage size={20} />}
                  onClick={() => {
                    setMobileNavOpen(false);
                    setExerciseLibraryModalOpen(true);
                  }}
                >
                  Библиотека упражнений
                </DrawerNavButton>
              </>
            ) : null}
          </nav>
        </MobileDrawer>
      ) : null}

      {showBottomNav ? (
        <BottomNav
          items={bottomNavItems}
          activeId={bottomNavActive}
          onChange={handleBottomNavChange}
        />
      ) : null}

      {renderSettingsModal()}
      {showNotificationsBell ? renderNotificationsModal() : null}

      <ExerciseInstructionSheet
        open={Boolean(openedTodoInstructionId)}
        todo={
          workoutTodos.find(
            (todo) => String(todo.id) === String(openedTodoInstructionId)
          ) || null
        }
        activeTab={instructionTab}
        onTabChange={setInstructionTab}
        onClose={() => setOpenedTodoInstructionId("")}
        historyItems={(() => {
          const current = workoutTodos.find(
            (todo) => String(todo.id) === String(openedTodoInstructionId)
          );
          if (!current) return [];
          return workoutTodos
            .filter((t) => {
              if (!t.is_completed) return false;
              if (current.exercise_id && t.exercise_id) {
                return String(t.exercise_id) === String(current.exercise_id);
              }
              return Boolean(current.exercise_name) && t.exercise_name === current.exercise_name;
            })
            .sort((a, b) => {
              const da = a.completed_at ? new Date(a.completed_at).getTime() : 0;
              const db = b.completed_at ? new Date(b.completed_at).getTime() : 0;
              return db - da;
            })
            .slice(0, 12)
            .map((t) => {
              const d = t.completed_at ? new Date(t.completed_at) : null;
              return {
                id: t.id,
                weightKg: t.actual_weight_kg,
                sets: t.actual_sets,
                reps: t.actual_reps,
                dateLabel: d
                  ? d.toLocaleDateString("ru-RU", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })
                  : "—",
                dateShort: d
                  ? d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" })
                  : "—",
              };
            });
        })()}
      />

      {currentUser.roles.includes("ADMIN") ? (
        <ExerciseLibraryModal
          open={exerciseLibraryModalOpen}
          onClose={() => setExerciseLibraryModalOpen(false)}
          exercises={exercises}
          onAfterSave={loadBaseData}
        />
      ) : null}

      {currentUser.roles.includes("ADMIN") && adminCoachDetailId ? (
        <AdminCoachDetailModal
          open={Boolean(adminCoachDetailId)}
          coachId={adminCoachDetailId}
          draft={
            coachCardDrafts[adminCoachDetailId] ||
            emptyCoachCardDraft(
              publicCoaches.find((c) => String(c.id) === String(adminCoachDetailId)) || {}
            )
          }
          saving={coachCardSavingId === adminCoachDetailId}
          onDraftChange={(patch) => updateCoachCardDraft(adminCoachDetailId, patch)}
          onSaveProfile={() => handleSaveCoachCard(adminCoachDetailId)}
          onClose={() => setAdminCoachDetailId("")}
          onCoachUpdated={(coach) => {
            if (!coach) return;
            setPublicCoaches((prev) =>
              prev.map((c) =>
                Number(c.id) === Number(coach.id) ? { ...c, ...coach } : c
              )
            );
            setCoachCardDrafts((prev) => ({
              ...prev,
              [String(coach.id)]: emptyCoachCardDraft(coach),
            }));
          }}
        />
      ) : null}

      {currentUser.roles.includes("ADMIN") && adminUserDetailId
        ? (() => {
            const detailUser = users.find(
              (u) => String(u.id) === String(adminUserDetailId)
            );
            if (!detailUser) return null;
            const coachPhoto =
              publicCoaches.find((c) => Number(c.id) === Number(detailUser.id))
                ?.photoUrl || null;
            const detailPhoto =
              detailUser.photoUrl || detailUser.photo_url || coachPhoto || null;
            return (
              <AdminUserDetailModal
                open
                user={detailUser}
                photoUrl={detailPhoto}
                onClose={() => setAdminUserDetailId("")}
                onOpenDetails={
                  (detailUser.roles || []).includes("CLIENT")
                    ? () => {
                        setAdminUserDetailId("");
                        setAdminClientDetailId(String(detailUser.id));
                      }
                    : null
                }
                onOpenCoachCard={
                  (detailUser.roles || []).includes("COACH")
                    ? () => {
                        const coach =
                          publicCoaches.find(
                            (c) => Number(c.id) === Number(detailUser.id)
                          ) || {
                            id: detailUser.id,
                            firstName:
                              detailUser.first_name || detailUser.firstName,
                            lastName:
                              detailUser.last_name || detailUser.lastName,
                            email: detailUser.email,
                            photoUrl: coachPhoto,
                            achievements: "",
                            ageYears: null,
                          };
                        setAdminUserDetailId("");
                        openAdminCoachDetail(coach);
                      }
                    : null
                }
              />
            );
          })()
        : null}

      {currentUser.roles.includes("ADMIN") && adminClientDetailId ? (
        <AdminClientDetailModal
          open
          clientId={adminClientDetailId}
          onClose={() => setAdminClientDetailId("")}
        />
      ) : null}

      {showClientStatisticsUi && statsModalOpen ? (
        <div className="settings-modal-root" role="presentation">
          <div
            className="settings-modal-backdrop"
            role="presentation"
            onClick={() => setStatsModalOpen(false)}
          />
          <div
            className="settings-modal-dialog settings-modal-dialog--stats card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stats-modal-title"
          >
            <div className="settings-modal-head">
              <h2 id="stats-modal-title">Статистика</h2>
              <button
                type="button"
                className="settings-modal-close"
                aria-label="Закрыть"
                onClick={() => setStatsModalOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="settings-modal-body stats-modal-body">
              <ul className="stats-modal-scales" aria-label="Краткая сводка">
                {dashboardSummaryCards.map((card) => (
                  <li key={card.title} className="stats-modal-scale">
                    <div className="stats-modal-scale-head">
                      <span className="stats-modal-scale-title">{card.title}</span>
                      <span className="stats-modal-scale-value">{card.value}</span>
                    </div>
                    <div
                      className="stats-modal-scale-track"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={card.progressPercent}
                      aria-label={`${card.title}: ${card.progressPercent}%`}
                    >
                      <div
                        className="stats-modal-scale-fill"
                        style={{ width: `${card.progressPercent}%` }}
                      />
                    </div>
                    {card.subtitle ? (
                      <p className="stats-modal-scale-sub muted">{card.subtitle}</p>
                    ) : null}
                  </li>
                ))}
              </ul>

              <div className="stats-modal-section-divider" />
              <section className="stats-modal-body-metrics" aria-labelledby="stats-modal-body-heading">
                <h3 id="stats-modal-body-heading" className="stats-modal-section-title">
                  Замеры
                </h3>
                {statsModalBodyMetricsHint ? (
                  <p className="stats-modal-metrics-placeholder muted">{statsModalBodyMetricsHint}</p>
                ) : bodyMetricInsights.every((row) => row.empty) ? (
                  <p className="stats-modal-metrics-placeholder muted">
                    Замеров пока нет. Добавьте первый в разделе «Прогресс».
                  </p>
                ) : (
                  <ul className="stats-modal-body-metric-list">
                    {bodyMetricInsights.map((row) => (
                      <li key={row.key} className="stats-modal-body-metric-row">
                        <div className="stats-modal-body-metric-top">
                          <span className="stats-modal-body-metric-label">{row.title}</span>
                          <span className="stats-modal-body-metric-value">
                            {row.empty ? "—" : row.latestDisplay}
                          </span>
                        </div>
                        {!row.empty ? (
                          <>
                            <MetricColumnChart
                              points={metricColumnSeriesForField(
                                metricsSortedAscForStats,
                                row.key
                              )}
                              unit={row.unit}
                              decimals={row.decimals}
                            />
                            {row.recordCount >= 2 && row.deltaFirstDisplay ? (
                              <p className="stats-metric-delta muted">
                                За всё время: {row.deltaFirstDisplay}
                              </p>
                            ) : !row.empty && row.recordCount === 1 ? (
                              <p className="stats-metric-delta muted">Пока один замер</p>
                            ) : null}
                            {row.recordCount >= 2 && row.deltaPrevDisplay ? (
                              <p className="stats-metric-delta muted">
                                С прошлого раза: {row.deltaPrevDisplay}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="stats-metric-delta muted">Замеров пока нет.</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}

      <main className="app-main" id="main-content">
      <section className={`grid main ${useMainSingleColumnLayout ? "one-column" : ""}`}>
        {coachOnCard ? (
          <DataCard id="app-section-coach-card" title={{ listing: "Размещение в каталоге", offers: "Тарифы", reviews: "Отзывы клиентов" }[coachCardView] || "Карточка тренера"}>
            <div className="segmented-tabs coach-card-views" role="tablist" aria-label="Карточка, тарифы, отзывы и размещение">
              {[
                { id: "card", label: "Карточка" },
                { id: "offers", label: "Тарифы" },
                { id: "reviews", label: "Отзывы" },
                { id: "listing", label: "Размещение" },
              ].map((view) => (
                <button
                  key={view.id}
                  type="button"
                  role="tab"
                  aria-selected={coachCardView === view.id}
                  className={`segmented-tab agg-seg${coachCardView === view.id ? " is-active" : ""}`}
                  onClick={() => setCoachCardView(view.id)}
                >
                  {view.label}
                </button>
              ))}
            </div>
            {coachCardView === "offers" ? (
              <CoachOffersPanel />
            ) : coachCardView === "reviews" ? (
              <CoachReviewsPanel />
            ) : coachCardView === "listing" ? (
              <CoachListingHub onOpenCard={() => setCoachCardView("card")} />
            ) : (
              <CoachCardHub onOpenListing={() => setCoachCardView("listing")} />
            )}
          </DataCard>
        ) : null}
        {onChat ? (
          <section id="app-section-chat" aria-label="Чат">
            <ChatHub
              side={coachOnlyView ? "coach" : "client"}
              currentUserId={currentUser.id}
              openPeerId={chatOpenPeerId}
              onPeerOpened={clearChatOpenPeer}
              onUnreadChange={setChatUnread}
            />
          </section>
        ) : null}
        {adminOnModeration ? (
          <DataCard id="app-section-coach-moderation" title="Модерация">
            <AdminModerationHub />
          </DataCard>
        ) : null}
        {showAdminPanel ? (
          <DataCard
            id="app-section-admin-users"
            className="admin-dashboard-card"
            title={adminOnOps ? "Управление" : "Пользователи"}
            headerRight={
              adminOnUsers || (adminOnOps && adminOpsTab === "users") ? (
                <div className="admin-console__search admin-console__search--header">
                  <label className="admin-console__search-field">
                    <span className="visually-hidden">Поиск пользователей</span>
                    <input
                      type="search"
                      value={
                        adminOnOps ? adminOpsUserQuery : adminUserQuery
                      }
                      placeholder="Имя или почта"
                      onChange={(e) =>
                        adminOnOps
                          ? setAdminOpsUserQuery(e.target.value)
                          : setAdminUserQuery(e.target.value)
                      }
                    />
                    <span className="admin-console__search-icon" aria-hidden="true">
                      <IconSearch size={18} />
                    </span>
                  </label>
                </div>
              ) : null
            }
          >
            <div
              className={`admin-console${
                adminOnOps ? " admin-console--ops" : " admin-console--users"
              }`}
            >
              {adminOnUsers ? (
                <>
              <div
                className="admin-console__stats"
                role="group"
                aria-label="Фильтр по ролям"
              >
                <button
                  type="button"
                  className={`admin-stat admin-stat--btn${
                    adminRoleFilter === "ALL" ? " is-active" : ""
                  }`}
                  aria-pressed={adminRoleFilter === "ALL"}
                  onClick={() => setAdminRoleFilter("ALL")}
                >
                  <span className="admin-stat__value">{users.length}</span>
                  <span className="admin-stat__label">Всего</span>
                </button>
                <button
                  type="button"
                  className={`admin-stat admin-stat--btn${
                    adminRoleFilter === "CLIENT" ? " is-active" : ""
                  }`}
                  aria-pressed={adminRoleFilter === "CLIENT"}
                  onClick={() => setAdminRoleFilter("CLIENT")}
                >
                  <span className="admin-stat__value">
                    {users.filter((u) => (u.roles || []).includes("CLIENT")).length}
                  </span>
                  <span className="admin-stat__label">Клиенты</span>
                </button>
                <button
                  type="button"
                  className={`admin-stat admin-stat--btn${
                    adminRoleFilter === "COACH" ? " is-active" : ""
                  }`}
                  aria-pressed={adminRoleFilter === "COACH"}
                  onClick={() => setAdminRoleFilter("COACH")}
                >
                  <span className="admin-stat__value">
                    {users.filter((u) => (u.roles || []).includes("COACH")).length}
                  </span>
                  <span className="admin-stat__label">Тренеры</span>
                </button>
              </div>

              <div className="admin-console__layout admin-console__layout--users-only">
                <section
                  className="admin-console__primary"
                  aria-labelledby="admin-section-users"
                >
                  <div className="admin-console__section-head">
                    <div>
                      <h3 id="admin-section-users" className="admin-panel-section-title">
                        Все пользователи
                      </h3>
                    </div>
                  </div>

                  {staffCompactUi ? (
                    <div className="admin-user-grid admin-user-grid--mx">
                      {users
                        .filter((user) => {
                          if (
                            adminRoleFilter !== "ALL" &&
                            !(user.roles || []).includes(adminRoleFilter)
                          ) {
                            return false;
                          }
                          const q = adminUserQuery.trim().toLowerCase();
                          if (!q) return true;
                          const hay = [
                            user.email,
                            user.firstName,
                            user.lastName,
                            user.first_name,
                            user.last_name,
                          ]
                            .filter(Boolean)
                            .join(" ")
                            .toLowerCase();
                          return hay.includes(q);
                        })
                        .map((user) => (
                          <AdminUserCard
                            key={user.id}
                            user={user}
                            photoUrl={
                              user.photoUrl ||
                              user.photo_url ||
                              publicCoaches.find(
                                (c) => Number(c.id) === Number(user.id)
                              )?.photoUrl ||
                              null
                            }
                            onOpen={() => {
                              setAdminUserDetailId(String(user.id));
                              setError("");
                            }}
                          />
                        ))}
                    </div>
                  ) : null}
                  <div
                    className={`history-table-wrap admin-users-table-wrap${
                      staffCompactUi ? " admin-users-table-wrap--desktop-only" : ""
                    }`}
                  >
                    <table className="history-table admin-users-table">
                      <thead>
                        <tr>
                          <th>Пользователь</th>
                          <th>Роль</th>
                          <th>Назначить роль</th>
                          <th>Действия</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users
                          .filter((user) => {
                            if (
                              adminRoleFilter !== "ALL" &&
                              !(user.roles || []).includes(adminRoleFilter)
                            ) {
                              return false;
                            }
                            const q = adminUserQuery.trim().toLowerCase();
                            if (!q) return true;
                            const hay = [
                              user.email,
                              user.firstName,
                              user.lastName,
                              user.first_name,
                              user.last_name,
                            ]
                              .filter(Boolean)
                              .join(" ")
                              .toLowerCase();
                            return hay.includes(q);
                          })
                          .map((user) => {
                            const isSelfRow =
                              currentUser?.id != null &&
                              String(user.id) === String(currentUser.id);
                            const selfRowHint =
                              "Свой аккаунт здесь изменить нельзя";
                            const fullName = formatCoachClientFullName(user);
                            const openUserCard = () => {
                              setAdminUserDetailId(String(user.id));
                              setError("");
                            };
                            return (
                              <tr
                                key={user.id}
                                className={[
                                  "admin-users-table__row--clickable",
                                  isSelfRow ? "admin-users-table__row--self" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                                aria-disabled={isSelfRow ? "true" : undefined}
                                title={
                                  isSelfRow
                                    ? selfRowHint
                                    : "Открыть карточку пользователя"
                                }
                              >
                                <td>
                                  <button
                                    type="button"
                                    className="admin-user-cell admin-user-cell--button"
                                    onClick={openUserCard}
                                  >
                                    <strong
                                      className="admin-user-cell__email"
                                      title={user.email}
                                    >
                                      {user.email}
                                    </strong>
                                    {fullName ? (
                                      <span className="muted admin-user-cell__name">
                                        {fullName}
                                      </span>
                                    ) : null}
                                  </button>
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="admin-users-table__role-hit"
                                    onClick={openUserCard}
                                    aria-label={`Открыть карточку ${user.email}`}
                                  >
                                    <AdminUserRoles roles={user.roles} />
                                  </button>
                                </td>
                                <td>
                                  <select
                                    value={roleDrafts[user.id] || ""}
                                    aria-label={`Новая роль для ${user.email}`}
                                    disabled={isSelfRow}
                                    tabIndex={isSelfRow ? -1 : undefined}
                                    onChange={(e) =>
                                      setRoleDrafts({
                                        ...roleDrafts,
                                        [user.id]: e.target.value,
                                      })
                                    }
                                  >
                                    <option value="">Выберите роль</option>
                                    <option value="CLIENT">Клиент</option>
                                    <option value="COACH">Тренер</option>
                                    <option value="ADMIN">Администратор</option>
                                  </select>
                                </td>
                                <td>
                                  <div className="row role-row">
                                    <button
                                      type="button"
                                      disabled={isSelfRow}
                                      tabIndex={isSelfRow ? -1 : undefined}
                                      onClick={() => handleAssignRole(user.id)}
                                    >
                                      Сохранить роль
                                    </button>
                                    <button
                                      type="button"
                                      className="danger-btn"
                                      disabled={isSelfRow}
                                      tabIndex={isSelfRow ? -1 : undefined}
                                      onClick={async () => {
                                        try {
                                          setError("");
                                          const isConfirmed = await confirmAction({
                                            title: `Удалить пользователя ${user.email}?`,
                                            text: "Аккаунт и все его данные будут удалены. Это действие нельзя отменить.",
                                            confirmLabel: "Удалить пользователя",
                                            danger: true,
                                          });
                                          if (!isConfirmed) return;
                                          await api.deleteUser(user.id);
                                          await loadBaseData();
                                        } catch (err) {
                                          setError(err.message);
                                        }
                                      }}
                                    >
                                      Удалить
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {adminRoleFilter === "COACH" ? (
                    <section
                      className="admin-action-card"
                      aria-labelledby="admin-section-coach-cards-users"
                      style={{ marginTop: 16 }}
                    >
                      <h3
                        id="admin-section-coach-cards-users"
                        className="admin-panel-section-title"
                      >
                        Карточки тренеров
                      </h3>
                      {publicCoaches.length === 0 ? (
                        <p className="muted">Тренеров пока нет.</p>
                      ) : (
                        <div className="coach-admin-grid">
                          {publicCoaches.map((coach) => (
                            <CoachCardPreview
                              key={coach.id}
                              coach={coach}
                              onOpen={() => openAdminCoachDetail(coach)}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  ) : null}
                </section>
              </div>
                </>
              ) : null}

              {adminOnOps ? (
                <div className="admin-console__ops admin-console__ops--tabbed" aria-label="Управление">
                  <div
                    className="coach-workspace-tabs admin-ops-tabs"
                    role="tablist"
                    aria-label="Разделы управления"
                  >
                    {[
                      { id: "coaches", label: "Тренеры" },
                      { id: "users", label: "Клиенты" },
                      { id: "exercises", label: "Упражнения" },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={adminOpsTab === tab.id}
                        className={`coach-workspace-tabs__btn${
                          adminOpsTab === tab.id ? " is-active" : ""
                        }`}
                        onClick={() => {
                          setAdminOpsTab(tab.id);
                          if (tab.id === "exercises") {
                            setExerciseLibraryModalOpen(true);
                          }
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {adminOpsTab === "coaches" ? (
                    <>
                      <section
                        className="admin-action-card"
                        aria-labelledby="admin-section-coach"
                      >
                        <h3 id="admin-section-coach" className="admin-panel-section-title">
                          Назначить тренера клиенту
                        </h3>
                        <form
                          className="form admin-assign-coach-form"
                          onSubmit={handleAssignClientToCoach}
                        >
                          <label className="form-field">
                            <select
                              required
                              aria-label="Клиент"
                              value={coachClientDraft.clientId}
                              onChange={(e) =>
                                setCoachClientDraft({
                                  ...coachClientDraft,
                                  clientId: e.target.value,
                                })
                              }
                            >
                              <option value="">Выберите клиента</option>
                              {users
                                .filter((user) => (user.roles || []).includes("CLIENT"))
                                .map((client) => (
                                  <option key={client.id} value={client.id}>
                                    {formatUserListLabel(client)}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="form-field">
                            <select
                              required
                              aria-label="Тренер"
                              value={coachClientDraft.coachId}
                              onChange={(e) =>
                                setCoachClientDraft({
                                  ...coachClientDraft,
                                  coachId: e.target.value,
                                })
                              }
                            >
                              <option value="">Выберите тренера</option>
                              {users
                                .filter((user) => (user.roles || []).includes("COACH"))
                                .map((coach) => {
                                  // Набран лимит клиентов — назначить нельзя (сервер тоже вернёт 409).
                                  const capacity = publicCoaches.find(
                                    (c) => Number(c.id) === Number(coach.id)
                                  )?.capacity;
                                  return (
                                    <option key={coach.id} value={coach.id} disabled={Boolean(capacity?.isBusy)}>
                                      {formatUserListLabel(coach)}
                                      {capacity
                                        ? capacity.isBusy
                                          ? `, мест нет (${capacity.activeClients}/${capacity.limit})`
                                          : `, свободно мест: ${capacity.slotsLeft}`
                                        : ""}
                                    </option>
                                  );
                                })}
                            </select>
                          </label>
                          <button type="submit">Назначить</button>
                        </form>
                      </section>

                      <section
                        className="admin-action-card admin-console__ops-full"
                        aria-labelledby="admin-section-coach-cards"
                      >
                        <h3 id="admin-section-coach-cards" className="admin-panel-section-title">
                          Карточки тренеров
                        </h3>
                        {publicCoaches.length === 0 ? (
                          <p className="muted">Тренеров пока нет.</p>
                        ) : (
                          <div className="coach-admin-grid">
                            {publicCoaches.map((coach) => (
                              <CoachCardPreview
                                key={coach.id}
                                coach={coach}
                                onOpen={() => openAdminCoachDetail(coach)}
                              />
                            ))}
                          </div>
                        )}
                      </section>
                    </>
                  ) : null}

                  {adminOpsTab === "users" ? (
                    <section
                      className="admin-action-card admin-console__ops-full"
                      aria-labelledby="admin-section-user-cards"
                    >
                      <h3 id="admin-section-user-cards" className="admin-panel-section-title">
                        Клиенты
                      </h3>
                      {(() => {
                        const clients = users.filter((user) =>
                          (user.roles || []).includes("CLIENT")
                        );
                        const filtered = clients.filter((user) => {
                          const q = adminOpsUserQuery.trim().toLowerCase();
                          if (!q) return true;
                          const hay = [
                            user.email,
                            user.firstName,
                            user.lastName,
                            user.first_name,
                            user.last_name,
                          ]
                            .filter(Boolean)
                            .join(" ")
                            .toLowerCase();
                          return hay.includes(q);
                        });
                        if (filtered.length === 0) {
                          return (
                            <p className="muted">
                              {clients.length === 0
                                ? "Пока нет клиентов."
                                : "Ничего не найдено."}
                            </p>
                          );
                        }
                        return (
                          <div className="admin-user-grid">
                            {filtered.map((user) => (
                              <AdminUserCard
                                key={user.id}
                                user={user}
                                photoUrl={
                                  user.photoUrl ||
                                  user.photo_url ||
                                  publicCoaches.find(
                                    (c) => Number(c.id) === Number(user.id)
                                  )?.photoUrl ||
                                  null
                                }
                                onOpen={() => {
                                  setAdminUserDetailId(String(user.id));
                                  setError("");
                                }}
                              />
                            ))}
                          </div>
                        );
                      })()}
                    </section>
                  ) : null}

                  {adminOpsTab === "exercises" ? (
                    <section
                      className="admin-action-card admin-console__ops-full"
                      aria-labelledby="admin-section-exercises"
                    >
                      <h3 id="admin-section-exercises" className="admin-panel-section-title">
                        Библиотека упражнений
                      </h3>
                      <button
                        type="button"
                        onClick={() => setExerciseLibraryModalOpen(true)}
                      >
                        Открыть библиотеку
                      </button>
                    </section>
                  ) : null}
                </div>
              ) : null}
            </div>
          </DataCard>
        ) : null}

        {clientOnCoaches ? (
          <CoachCatalogHub
            onEngagementChanged={() => {
              loadClientAccess();
              loadClientData();
            }}
          />
        ) : null}
        {coachOnlyView && (coachMobileTab === "clients" || (coachDesktopSplit && coachMobileTab === "workspace")) ? (
          <CoachRequestsPanel onChanged={() => loadBaseData()} onCountChange={setCoachRequestCount} />
        ) : null}
        {showMainWorkspaceCard ? (
        <DataCard
          id="app-section-client-workspace"
          className={isClientRole ? "client-workspace-card" : undefined}
          title={
            currentUser.roles.includes("CLIENT")
              ? clientWorkspaceTitle
              : adminOnProfile
                ? "Профиль"
                : isAdminConsoleView && adminLoadedClientUser
                  ? "Данные клиента"
                  : coachOnlyView && coachMobileTab === "notes"
                    ? "Заметки"
                    : coachOnlyView && coachMobileTab === "profile"
                      ? "Профиль"
                      : currentUser.roles.includes("COACH")
                        ? "Мои клиенты"
                        : "Панель клиента"
          }
        >
          {currentUser.roles.includes("COACH") ? (
            <>
              {showCoachProfilePane && myCoachProfile && myCoachDraft ? (
                <div className="coach-profile-flat" id="app-section-coach-profile">
                  <aside className="coach-profile-flat__photo">
                    <label className="coach-profile-flat__photo-box">
                      {normalizeMediaUrl(myCoachProfile.photoUrl) ? (
                        <img src={normalizeMediaUrl(myCoachProfile.photoUrl)} alt="" />
                      ) : (
                        <span className="coach-profile-flat__photo-placeholder" aria-hidden="true">
                          {profileInitials}
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        aria-label="Загрузить фото"
                        onChange={(e) =>
                          updateCoachCardDraft(myCoachProfile.id, {
                            photoFile: e.target.files?.[0] || null,
                          })
                        }
                      />
                    </label>
                  </aside>
                  <div className="coach-profile-flat__main">
                    <form
                      className="coach-profile-flat__form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSaveCoachCard(myCoachProfile.id);
                      }}
                    >
                      <label className="form-field">
                        <span>Имя</span>
                        <input
                          required
                          value={myCoachDraft.firstName}
                          onChange={(e) =>
                            updateCoachCardDraft(myCoachProfile.id, {
                              firstName: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Фамилия</span>
                        <input
                          required
                          value={myCoachDraft.lastName}
                          onChange={(e) =>
                            updateCoachCardDraft(myCoachProfile.id, {
                              lastName: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Возраст</span>
                        <input
                          type="number"
                          min={16}
                          max={100}
                          value={myCoachDraft.ageYears}
                          onChange={(e) =>
                            updateCoachCardDraft(myCoachProfile.id, {
                              ageYears: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="form-field coach-profile-flat__full">
                        <span>Достижения</span>
                        <textarea
                          rows={4}
                          value={myCoachDraft.achievements}
                          onChange={(e) =>
                            updateCoachCardDraft(myCoachProfile.id, {
                              achievements: e.target.value,
                            })
                          }
                        />
                      </label>
                      <div className="coach-profile-flat__actions">
                        <button
                          type="submit"
                          disabled={coachCardSavingId === String(myCoachProfile.id)}
                        >
                          {coachCardSavingId === String(myCoachProfile.id)
                            ? "Сохранение…"
                            : "Сохранить"}
                        </button>
                        <button
                          type="button"
                          className="danger-btn profile-logout-btn"
                          onClick={handleLogout}
                        >
                          Выйти из аккаунта
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              ) : null}
              {!showCoachProfilePane && !showCoachNotesSection ? (
              <div
                className={[
                  "coach-layout",
                  coachOnlyView && staffCompactUi ? "coach-layout--compact-tabs" : "",
                  !(showCoachClientsPane && showCoachWorkspacePane)
                    ? "coach-layout--single"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
              {showCoachClientsPane ? (
              <div className="coach-left-pane">
                <div className="list-wrap coach-clients-panel">
                  {coachClients.length === 0 ? (
                    <p className="muted">Клиентов пока нет.</p>
                  ) : (
                    <ul className="coach-clients-grid">
                      {coachClients.map((client) => {
                        const fullName = formatCoachClientFullName(client);
                        const initials = (
                          [client.first_name, client.last_name]
                            .map((x) => (x != null ? String(x).trim() : ""))
                            .filter(Boolean)
                            .map((x) => x[0])
                            .join("") ||
                          String(client.email || "?").slice(0, 1)
                        ).toUpperCase();
                        const isOpen =
                          String(selectedCoachClientId) === String(client.id);
                        return (
                          <li key={client.id}>
                            <button
                              type="button"
                              className={`coach-client-card${isOpen ? " is-active" : ""}`}
                              onClick={() => handleCoachClientToggle(client.id)}
                              aria-pressed={isOpen}
                            >
                              <span className="coach-client-card__avatar" aria-hidden="true">
                                {initials.slice(0, 2)}
                              </span>
                              <span className="coach-client-card__name">
                                {fullName || client.email}
                              </span>
                              {fullName ? (
                                <span className="coach-client-card__email muted">
                                  {client.email}
                                </span>
                              ) : null}
                              <span className="coach-client-card__action">
                                {isOpen ? "Закрыть" : "Открыть"}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {selectedCoachClient && showCoachClientsPane && !showCoachWorkspacePane ? (
                    <div className="coach-clients-panel__detail">
                      <CoachClientProfileCard
                        client={selectedCoachClient}
                        metrics={metrics}
                        trainingDays={trainingDays}
                        programs={programs}
                        workoutTodos={workoutTodos}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
              ) : null}

              {showCoachWorkspacePane ? (
              <div className="coach-right-pane">
                {selectedCoachClientId ? (
                  <>
                    <div className="coach-workspace-backrow">
                      <button
                        type="button"
                        className="coach-workspace-back"
                        onClick={() => {
                          setSelectedCoachClientId("");
                          setCoachMobileTab("clients");
                        }}
                      >
                        ← К клиентам
                      </button>
                      <strong className="coach-workspace-backrow__name">
                        {selectedCoachClientName || "Клиент"}
                      </strong>
                    </div>
                    <div
                      className="coach-workspace-tabs"
                      role="tablist"
                      aria-label="Разделы работы с клиентом"
                    >
                      {[
                        { id: "client", label: "Клиент" },
                        { id: "assign", label: "Назначить" },
                        { id: "schedule", label: "Расписание" },
                        { id: "nutrition", label: "Питание" },
                        { id: "metrics", label: "Замеры" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={coachWorkspaceTab === tab.id}
                          className={`coach-workspace-tabs__btn${
                            coachWorkspaceTab === tab.id ? " is-active" : ""
                          }`}
                          onClick={() => setCoachWorkspaceTab(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    {coachWorkspaceTab === "client" ? (
                      <>
                        <CoachClientProfileCard
                          client={selectedCoachClient}
                          metrics={metrics}
                          trainingDays={trainingDays}
                          programs={programs}
                          workoutTodos={workoutTodos}
                        />
                        <div className="coach-workspace-shortcuts">
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => {
                              setChatOpenPeerId(selectedCoachClientId);
                              setCoachMobileTab("chat");
                            }}
                          >
                            Открыть переписку
                          </button>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => setCoachWorkspaceTab("schedule")}
                          >
                            Открыть тренировки
                          </button>
                        </div>
                      </>
                    ) : null}

                    {/* Скрыта, а не размонтирована: черновик не пропадает при переходе в «Расписание». */}
                    <div hidden={coachWorkspaceTab !== "assign"}>
                      {selectedCoachClient?.includes_training ? (
                        <AssignExerciseForm
                          key={selectedCoachClientId}
                          exercises={exercises}
                          activeDays={activeTrainingWeekdaySet}
                          defaultDay={
                            activeTrainingWeekdaySet.has(selectedCalendarWeekday)
                              ? selectedCalendarWeekday
                              : null
                          }
                          onAssign={handleCoachAssignExercise}
                        />
                      ) : (
                        <p className="muted">В тариф клиента не входят тренировки, план он составляет сам.</p>
                      )}
                    </div>

                    {coachWorkspaceTab === "nutrition" ? (
                      <ClientNutritionPanel key={selectedCoachClientId} clientId={selectedCoachClientId} />
                    ) : null}
                  </>
                ) : (
                  <p className="muted">
                    {coachOnlyView && coachMobileTab === "workspace"
                      ? "Выберите клиента в разделе «Клиенты»."
                      : "Выберите клиента из списка."}
                  </p>
                )}
              </div>
              ) : null}
              </div>
              ) : null}
            </>
          ) : null}

          {showCoachNotesSection ? <CoachNotesHub /> : null}

          {showProfileSection ? (
            <div id="app-section-profile" className="profile-section profile-section--stack">
              {isClientRole ? (
                <div className="coach-profile-flat client-profile" id="app-section-client-profile">
                  <aside className="coach-profile-flat__photo">
                    <label className="coach-profile-flat__photo-box">
                      {normalizeMediaUrl(clientProfile?.photoUrl) ? (
                        <img src={normalizeMediaUrl(clientProfile.photoUrl)} alt="" />
                      ) : (
                        <span className="coach-profile-flat__photo-placeholder" aria-hidden="true">
                          {profileInitials}
                        </span>
                      )}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/gif,image/webp"
                        aria-label="Загрузить фото"
                        onChange={(e) =>
                          setClientProfileDraft((prev) => ({
                            ...prev,
                            photoFile: e.target.files?.[0] || null,
                          }))
                        }
                      />
                    </label>
                    <p className="client-profile__photo-hint">
                      {clientProfileDraft.photoFile ? "Фото выбрано. Сохраните изменения" : "Изменить фото"}
                    </p>
                  </aside>
                  <div className="coach-profile-flat__main">
                    <form
                      className="coach-profile-flat__form"
                      onSubmit={handleSaveClientProfile}
                    >
                      <label className="form-field">
                        <span>Имя</span>
                        <input
                          required
                          value={clientProfileDraft.firstName}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              firstName: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Фамилия</span>
                        <input
                          required
                          value={clientProfileDraft.lastName}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              lastName: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Дата рождения</span>
                        <input
                          type="date"
                          required
                          max={todayIsoDateInputMax()}
                          value={clientProfileDraft.birthDate}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              birthDate: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Рост, см</span>
                        <input
                          type="number"
                          min={100}
                          max={250}
                          step="0.1"
                          value={clientProfileDraft.heightCm}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              heightCm: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Вес, кг</span>
                        <input
                          type="number"
                          min={30}
                          max={300}
                          step="0.1"
                          value={clientProfileDraft.weightKg}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              weightKg: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label className="form-field coach-profile-flat__full">
                        <span>Цель тренировок</span>
                        <textarea
                          rows={3}
                          value={clientProfileDraft.trainingGoal}
                          onChange={(e) =>
                            setClientProfileDraft((prev) => ({
                              ...prev,
                              trainingGoal: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <div className="coach-profile-flat__actions">
                        <button type="submit" disabled={clientProfileSaving}>
                          {clientProfileSaving ? "Сохранение…" : "Сохранить"}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              ) : (
                <div className="admin-profile-panel" id="app-section-admin-profile">
                  <header className="admin-profile-panel__head">
                    <div className="admin-profile-panel__avatar" aria-hidden="true">
                      {profileInitials}
                    </div>
                    <div>
                      <h2 className="admin-profile-panel__name">{profileFullName}</h2>
                      <p className="muted" style={{ margin: "4px 0 0" }}>
                        {currentUser.email}
                      </p>
                      <span className="profile-hero__badge">
                        {currentUser.roles
                          .map((role) => roleLabelsRu[role] || role)
                          .join(", ")}
                      </span>
                    </div>
                  </header>
                  <form className="form admin-profile-panel__form" onSubmit={handleSaveProfile}>
                    <label className="form-field">
                      <span>Имя</span>
                      <input
                        required
                        value={settingsDraft.firstName}
                        autoComplete="given-name"
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, firstName: e.target.value })
                        }
                      />
                    </label>
                    <label className="form-field">
                      <span>Фамилия</span>
                      <input
                        required
                        value={settingsDraft.lastName}
                        autoComplete="family-name"
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, lastName: e.target.value })
                        }
                      />
                    </label>
                    <label className="form-field admin-profile-panel__full">
                      <span>Электронная почта</span>
                      <input
                        type="email"
                        required
                        value={settingsDraft.email}
                        autoComplete="email"
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, email: e.target.value })
                        }
                      />
                    </label>
                    <p className="label settings-password-heading admin-profile-panel__full">
                      Смена пароля
                    </p>
                    <label className="form-field">
                      <span>Новый пароль</span>
                      <div className="password-field">
                        <input
                          type={showSettingsPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={settingsDraft.newPassword}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, newPassword: e.target.value })
                          }
                        />
                        <button
                          type="button"
                          className="password-toggle"
                          onClick={() => setShowSettingsPassword((prev) => !prev)}
                          aria-label={
                            showSettingsPassword ? "Скрыть пароль" : "Показать пароль"
                          }
                          title={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                        >
                          <IconEye />
                        </button>
                      </div>
                    </label>
                    <label className="form-field">
                      <span>Повторите новый пароль</span>
                      <div className="password-field">
                        <input
                          type={showSettingsPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={settingsDraft.confirmPassword}
                          onChange={(e) =>
                            setSettingsDraft({
                              ...settingsDraft,
                              confirmPassword: e.target.value,
                            })
                          }
                        />
                        <button
                          type="button"
                          className="password-toggle"
                          onClick={() => setShowSettingsPassword((prev) => !prev)}
                          aria-label={
                            showSettingsPassword ? "Скрыть пароль" : "Показать пароль"
                          }
                          title={showSettingsPassword ? "Скрыть пароль" : "Показать пароль"}
                        >
                          <IconEye />
                        </button>
                      </div>
                    </label>
                    {settingsNeedsPassword ? (
                      <label className="form-field admin-profile-panel__full">
                        <span>Текущий пароль</span>
                        <input
                          type={showSettingsPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={settingsDraft.currentPassword}
                          onChange={(e) =>
                            setSettingsDraft({ ...settingsDraft, currentPassword: e.target.value })
                          }
                        />
                        <small className="muted">
                          {currentUser.hasGoogle
                            ? "Нужен для смены почты или пароля. Если пароля нет, войдите через Google заново и сохраните в течение 10 минут."
                            : "Нужен для смены почты или пароля."}
                        </small>
                      </label>
                    ) : null}
                    <div className="admin-profile-panel__actions admin-profile-panel__full">
                      <button type="submit" disabled={settingsSaving}>
                        {settingsSaving ? "Сохранение…" : "Сохранить"}
                      </button>
                      <button
                        type="button"
                        className="danger-btn profile-logout-btn"
                        onClick={handleLogout}
                      >
                        Выйти из аккаунта
                      </button>
                    </div>
                  </form>
                </div>
              )}
              {isClientRole ? (
                <TrainingScheduleSection
                  trainingDays={trainingDays}
                  onAdd={async (code) => {
                    await api.createTrainingDay(code);
                    await loadClientData();
                  }}
                  onRemove={async (id) => {
                    await api.deleteTrainingDay(id);
                    await loadClientData();
                  }}
                />
              ) : null}
              {isClientRole ? (
                <button type="button" className="btn btn--secondary client-profile__logout" onClick={handleLogout}>
                  Выйти из аккаунта
                </button>
              ) : null}
            </div>
          ) : null}

          {showProgramsSection ? (
            <div id="app-section-programs" className="list-wrap dashboard-section dashboard-section--programs">
              <p className="label">Программы</p>
              <ul className="list">
                {programs.map((program) => (
                  <li key={program.id}>
                    <span>{program.name}</span>
                    <span className="tag">{program.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {showMetricsSection ? (
          <div id="app-section-metrics" className="list-wrap dashboard-section dashboard-section--metrics">
            <>
                {!currentUser.roles.includes("COACH") ? (
                  <p className="label">Замеры</p>
                ) : null}
                {metrics.length === 0 ? <p className="muted">Замеров пока нет.</p> : null}
                <ul className="list">
                  {metrics.map((metric) => (
                    <li key={metric.id} className="metric-item">
                      <div className="metric-head">
                        <strong>{formatShortDateRu(metric.metric_date)}</strong>
                      </div>
                      <div className="metric-grid">
                        {[
                          ["Вес", metric.weight_kg, "кг"],
                          ["Рост", metric.height_cm, "см"],
                          ["ИМТ", metric.bmi, ""],
                          ["Грудь", metric.chest_cm, "см"],
                          ["Талия", metric.waist_cm, "см"],
                          ["Бёдра", metric.hips_cm, "см"],
                        ]
                          .filter(([, value]) => value != null && value !== "")
                          .map(([label, value, unit]) => (
                            <span key={label}>
                              {label}: {formatMetricNum(value, unit)}
                            </span>
                          ))}
                      </div>
                      {metric.note ? <p className="muted">Комментарий: {metric.note}</p> : null}
                    </li>
                  ))}
                </ul>
                {!currentUser.roles.includes("COACH") ? (
                  <div className="list-wrap">
                    <p className="label">Замеры по неделям</p>
                    {weeklyMetricsHistoryRows.length > 0 ? (
                      <div className="history-table-wrap">
                        <table className="history-table">
                          <thead>
                            <tr>
                              <th>Неделя (с)</th>
                              <th>Вес</th>
                              <th>Рост</th>
                              <th>ИМТ</th>
                              <th>Грудь</th>
                              <th>Талия</th>
                              <th>Бёдра</th>
                              <th>Записей</th>
                            </tr>
                          </thead>
                          <tbody>
                            {weeklyMetricsHistoryRows.map((row) => (
                              <tr key={row.weekStart}>
                                <td>{row.weekStart}</td>
                                <td>{row.avgWeight}</td>
                                <td>{row.avgHeight}</td>
                                <td>{row.avgBmi}</td>
                                <td>{row.avgChest}</td>
                                <td>{row.avgWaist}</td>
                                <td>{row.avgHips}</td>
                                <td>{row.total}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="muted">Замеров пока нет.</p>
                    )}
                  </div>
                ) : null}
            </>
          </div>
          ) : null}

          {showWorkoutsSection && isClientRole ? (
            <ClientWorkoutHub
              weekDates={weekDates}
              selectedCalendarDate={selectedCalendarDate}
              isDayDone={weekDayIsDone}
              selectedDay={localIsoDate(selectedCalendarDate)}
              isDayPlanned={dayHasWorkout}
              nextWorkoutTitle={nextWorkoutTitle}
              hasCoach={clientAccess.coach}
              onSelectDate={selectCalendarDate}
              onGoToday={() => {
                const now = new Date();
                selectCalendarDate(now);
                setCalendarCursor(new Date(now.getFullYear(), now.getMonth(), 1));
              }}
              todos={selectedDateTodos}
              missedTodos={missedTodos}
              allTodos={workoutTodos}
              isFutureDate={isLocalCalendarDateAfterToday(selectedCalendarDate)}
              todoDrafts={todoDrafts}
              onTodoDraftChange={(todoId, patch) =>
                setTodoDrafts({
                  ...todoDrafts,
                  [todoId]: { ...todoDrafts[todoId], ...patch },
                })
              }
              onCompleteTodo={handleCompleteTodo}
              canCompleteTodo={(todo) =>
                clientCanCompleteTodoOnDate(todo, selectedCalendarDate)
              }
              isTodoDone={(todo) =>
                todoIsCompletedOnCalendarDate(todo, selectedCalendarDate)
              }
              onOpenInstruction={(todo) => {
                setInstructionTab("about");
                setOpenedTodoInstructionId(String(todo.id));
              }}
              exercises={exercises}
              canSelfPlan={clientAccess.selfPlan}
              onPlanChanged={loadClientData}
            />
          ) : null}

          {showClientCalendarSection ? (
            <div className="client-calendar-page fx-activity" id="app-section-client-calendar">
              <ClientMonthCalendar
                cursor={calendarCursor}
                selectedDate={selectedCalendarDate}
                cells={monthCells.map((cell) =>
                  cell.isEmpty
                    ? { key: cell.key, date: null }
                    : {
                        key: cell.key,
                        date: cell.date,
                        todosCount: cell.todosCount,
                        completedCount: cell.completedCount,
                      }
                )}
                onPrevMonth={() => goToMonth(-1)}
                onNextMonth={() => goToMonth(1)}
                onSelectDate={(date) => {
                  if (isSameCalendarDay(date, selectedCalendarDate)) {
                    setClientMobileTab("workouts");
                    return;
                  }
                  selectCalendarDate(date);
                }}
                onGoToday={() => {
                  const now = new Date();
                  selectCalendarDate(now);
                  setCalendarCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                }}
              />
              <section className="client-calendar-agenda" aria-label="План на день">
                <div className="client-calendar-agenda__head">
                  <h3>{dayTitle(selectedCalendarDate)}</h3>
                  {selectedDateTodos.length > 0 ? (
                    <button
                      type="button"
                      className="link-btn client-calendar-agenda__cta"
                      onClick={() => setClientMobileTab("workouts")}
                    >
                      К тренировке
                    </button>
                  ) : null}
                </div>
                {selectedDateTodos.length === 0 ? (
                  <p className="muted fx-empty">
                    Тренировки в этот день нет.{nextWorkoutTitle ? ` Следующая: ${nextWorkoutTitle}.` : ""}
                  </p>
                ) : (
                  <ul className="fx-agenda-list">
                    {selectedDateTodos.map((todo) => {
                      const done = todoIsCompletedOnCalendarDate(
                        todo,
                        selectedCalendarDate
                      );
                      return (
                        <li key={todo.id} className={done ? "is-done" : undefined}>
                          <span>{todo.exercise_name || todo.title}</span>
                          <small className="muted">{agendaLoad(todo, selectedCalendarDate, done)}</small>
                          {done ? <CheckIcon /> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          ) : null}

          {showClientProgressSection ? (
            <div className="client-progress-page" id="app-section-client-progress-tab">
              <ProgressHub metrics={metrics} onMetricAdded={loadClientData} shareName={dashboardName} />
            </div>
          ) : null}

          {showNutritionSection ? <NutritionHub /> : null}

          {showWorkoutsSection && coachOnlyView ? (
            <>
              <WeekStrip
                weekDates={weekDates}
                selectedDate={selectedCalendarDate}
                isDayDone={weekDayIsDone}
                onSelectDate={selectCalendarDate}
                title="Эта неделя"
              />
              <section className="week-strip-card" aria-label="Упражнений по дням">
                <h3 className="week-strip-card__title">Упражнений по дням</h3>
                <div className="hours-bars">
                  {hoursBarsData.map((bar) => {
                    const heightPct = Math.max(8, Math.round((bar.count / hoursBarsPeak) * 100));
                    const isPeak = bar.count === hoursBarsPeak && bar.count > 0;
                    return (
                      <div key={localIsoDate(bar.date)} className="hours-bars__col">
                        <div
                          className={`hours-bars__bar${isPeak ? " is-peak" : ""}`}
                          style={{ height: `${heightPct}%` }}
                          title={`Упражнений: ${bar.count}`}
                        />
                        <span className="hours-bars__label">{bar.label}</span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          ) : null}

          {showWorkoutsSection && !isClientRole ? (
          <div
            id="app-section-workouts"
            className={`list-wrap dashboard-section dashboard-section--workouts${isClientRole ? " dashboard-section--workouts-client" : ""}`}
          >
            {!coachOnlyView ? (
              <>
                <p className="label">Дни тренировок</p>
                {currentUser.roles.includes("CLIENT") ? (
                  <form className="form weekday-multi-form" onSubmit={handleAddTrainingDay}>
                    <div className="weekday-multi-pick" role="group" aria-label="Дни недели">
                      {WEEKDAY_OPTIONS.map((weekdayOption) => {
                        const already = trainingDays.some(
                          (day) => Number(day.weekday_code) === Number(weekdayOption.value)
                        );
                        const selected = newTrainingDays.includes(Number(weekdayOption.value));
                        return (
                          <button
                            key={weekdayOption.value}
                            type="button"
                            className={`weekday-chip${selected ? " is-selected" : ""}${
                              already ? " is-added" : ""
                            }`}
                            disabled={already}
                            aria-pressed={selected}
                            onClick={() => toggleNewTrainingDay(weekdayOption.value)}
                          >
                            {weekdayOption.label}
                          </button>
                        );
                      })}
                    </div>
                    <button type="submit" disabled={newTrainingDays.length === 0}>
                      Добавить дни
                      {newTrainingDays.length > 0 ? ` (${newTrainingDays.length})` : ""}
                    </button>
                  </form>
                ) : null}
                <ul className="list training-days-strip">
                  {trainingDays.map((day) => (
                    <li key={day.id} className="training-day-item">
                      <button
                        type="button"
                        className={`training-day-btn ${
                          String(selectedTrainingWeekday) === String(day.weekday_code)
                            ? "active"
                            : ""
                        }`}
                        onClick={() => setSelectedTrainingWeekday(String(day.weekday_code))}
                      >
                        {WEEKDAY_OPTIONS.find(
                          (weekdayOption) =>
                            Number(weekdayOption.value) === Number(day.weekday_code)
                        )?.label || `День ${day.weekday_code}`}
                      </button>
                      {currentUser.roles.includes("CLIENT") ? (
                        <button type="button" onClick={() => handleDeleteTrainingDay(day.id)}>
                          Удалить
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            <div className="workout-board">
              <section className="workout-board__calendar" aria-label="Календарь тренировок">
            <div className="calendar-wrap">
              <div className="calendar-head">
                <button type="button" onClick={() => goToMonth(-1)}>
                  ‹
                </button>
                <strong>{calendarMonthLabel}</strong>
                <button type="button" onClick={() => goToMonth(1)}>
                  ›
                </button>
              </div>
              <div className="calendar-weekdays">
                {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((weekday) => (
                  <span key={weekday}>{weekday}</span>
                ))}
              </div>
              <div className="calendar-grid">
                {monthCells.map((cell) =>
                  cell.isEmpty ? (
                    <div key={cell.key} className="calendar-cell empty" />
                  ) : (
                    <button
                      key={cell.key}
                      type="button"
                      aria-current={isSameCalendarDay(calendarToday, cell.date) ? "date" : undefined}
                      className={`calendar-cell day ${
                        isSameCalendarDay(selectedCalendarDate, cell.date) ? "selected" : ""
                      } ${isSameCalendarDay(calendarToday, cell.date) ? "today" : ""}`}
                      onClick={() => selectCalendarDate(cell.date)}
                    >
                      <span className="day-number">{cell.day}</span>
                      {cell.todosCount > 0 ? (
                        <span className="day-stats">
                          {cell.completedCount}/{cell.todosCount}
                        </span>
                      ) : null}
                    </button>
                  )
                )}
              </div>
            </div>
              </section>

              <section className="workout-board__tasks" aria-label="Упражнения на выбранный день">
            <div className="list-wrap">
              <p className="label">Тренировки на {selectedDateLabel}</p>
              {currentUser.roles.includes("CLIENT") &&
              isLocalCalendarDateAfterToday(selectedCalendarDate) ? (
                <p className="muted">
                  Тренировку нельзя отметить заранее.
                </p>
              ) : null}
              <div className="row filters-row">
                <select
                  value={todoStatusFilter}
                  onChange={(e) => setTodoStatusFilter(e.target.value)}
                >
                  <option value="all">Все упражнения</option>
                  <option value="completed">Только выполненные</option>
                  <option value="pending">Только невыполненные</option>
                </select>
                <select
                  value={todoCommentFilter}
                  onChange={(e) => setTodoCommentFilter(e.target.value)}
                >
                  <option value="all">Все комментарии</option>
                  <option value="with_comment">Только с комментарием</option>
                  <option value="without_comment">Только без комментария</option>
                </select>
              </div>
              <ul className="list workout-task-list">
                {filteredSelectedDateTodos.map((todo) => {
                  const doneOnSelected = todoIsCompletedOnCalendarDate(todo, selectedCalendarDate);
                  const canCompleteOnSelected =
                    currentUser.roles.includes("CLIENT") &&
                    clientCanCompleteTodoOnDate(todo, selectedCalendarDate);
                  const coachUnderplannedAlert =
                    currentUser.roles.includes("COACH") &&
                    todoHasUnderplannedActuals(todo, selectedCalendarDate);
                  const allowsWeight = exerciseAllowsExternalWeight({
                    load_type: todo.exercise_load_type,
                    muscle_group: todo.exercise_muscle_group,
                  });
                  const m = (v, unit = "") =>
                    v != null && v !== "" ? `${formatNumber(v)}${unit ? ` ${unit}` : ""}` : "—";
                  const showLoggedFact = doneOnSelected;
                  return (
                  <li
                    key={todo.id}
                    className={[
                      "metric-item",
                      "workout-task-card",
                      coachUnderplannedAlert ? "workout-task-card--underplanned" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className="metric-head workout-task-head">
                      <strong className="workout-task-title">
                        {todo.exercise_name || todo.title}
                      </strong>
                      <div className="workout-task-head-badges">
                        {coachUnderplannedAlert ? (
                          <span className="coach-underplanned-badge" title="Результат ниже плана">
                            Ниже плана
                          </span>
                        ) : null}
                        <span
                          className={`status-pill ${
                            doneOnSelected ? "status-done" : "status-pending"
                          }`}
                        >
                          {doneOnSelected ? "Выполнено" : "Не выполнено"}
                        </span>
                        {showCoachOrAdminProgramDelete ? (
                          <button
                            type="button"
                            className="danger-btn workout-task-delete-btn"
                            onClick={() => handleDeleteWorkoutTodo(todo.id)}
                          >
                            Удалить из плана
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {todo.exercise_id ? (
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          setInstructionTab("about");
                          setOpenedTodoInstructionId(String(todo.id));
                        }}
                      >
                        Открыть инструкцию
                      </button>
                    ) : null}
                    <div className="workout-metrics-compare">
                      <div className="workout-metrics-col workout-metrics-col--plan">
                        <p className="workout-metrics-col-label">План</p>
                        <div className="workout-metric-chips">
                          {allowsWeight ? (
                            <div className="workout-metric-chip">
                              <span className="workout-metric-chip-k">Вес</span>
                              <span className="workout-metric-chip-v">
                                {m(todo.planned_weight_kg, "кг")}
                              </span>
                            </div>
                          ) : (
                            <div className="workout-metric-chip">
                              <span className="workout-metric-chip-k">Нагрузка</span>
                              <span className="workout-metric-chip-v">вес тела</span>
                            </div>
                          )}
                          <div className="workout-metric-chip">
                            <span className="workout-metric-chip-k">Подходы</span>
                            <span className="workout-metric-chip-v">{m(todo.planned_sets)}</span>
                          </div>
                          <div className="workout-metric-chip">
                            <span className="workout-metric-chip-k">Повторы</span>
                            <span className="workout-metric-chip-v">{m(todo.planned_reps)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="workout-metrics-col workout-metrics-col--actual">
                        <p className="workout-metrics-col-label">Результат</p>
                        <div className="workout-metric-chips">
                          {canCompleteOnSelected && !doneOnSelected ? (
                            <>
                              {allowsWeight ? (
                                <div className="workout-metric-chip">
                                  <span className="workout-metric-chip-k">Вес</span>
                                  <input
                                    {...DECIMAL_INPUT_PROPS}
                                    className="workout-metric-value-input"
                                    placeholder="кг"
                                    aria-label="Фактический вес, кг"
                                    disabled={!canCompleteOnSelected}
                                    value={String(todoDrafts[todo.id]?.actualWeightKg || "").replace(".", ",")}
                                    onChange={(e) =>
                                      setTodoDrafts({
                                        ...todoDrafts,
                                        [todo.id]: {
                                          ...todoDrafts[todo.id],
                                          actualWeightKg: decimalOnly(e.target.value),
                                        },
                                      })
                                    }
                                  />
                                </div>
                              ) : null}
                              <div className="workout-metric-chip">
                                <span className="workout-metric-chip-k">Подходы</span>
                                <input
                                  {...INT_INPUT_PROPS}
                                  min="0"
                                  className="workout-metric-value-input"
                                  placeholder="шт."
                                  aria-label="Фактические подходы"
                                  disabled={!canCompleteOnSelected}
                                  value={todoDrafts[todo.id]?.actualSets || ""}
                                  onChange={(e) =>
                                    setTodoDrafts({
                                      ...todoDrafts,
                                      [todo.id]: {
                                        ...todoDrafts[todo.id],
                                        actualSets: digitsOnly(e.target.value),
                                      },
                                    })
                                  }
                                />
                              </div>
                              <div className="workout-metric-chip">
                                <span className="workout-metric-chip-k">Повторы</span>
                                <input
                                  {...INT_INPUT_PROPS}
                                  min="0"
                                  className="workout-metric-value-input"
                                  placeholder="шт."
                                  aria-label="Фактические повторы"
                                  disabled={!canCompleteOnSelected}
                                  value={todoDrafts[todo.id]?.actualReps || ""}
                                  onChange={(e) =>
                                    setTodoDrafts({
                                      ...todoDrafts,
                                      [todo.id]: {
                                        ...todoDrafts[todo.id],
                                        actualReps: digitsOnly(e.target.value),
                                      },
                                    })
                                  }
                                />
                              </div>
                            </>
                          ) : (
                            <>
                              {allowsWeight ? (
                                <div
                                  className={[
                                    "workout-metric-chip",
                                    currentUser.roles.includes("COACH") &&
                                    doneOnSelected &&
                                    metricActualBelowPlan(
                                      todo.planned_weight_kg,
                                      todo.actual_weight_kg
                                    )
                                      ? "workout-metric-chip--below-plan"
                                      : "",
                                  ]
                                    .filter(Boolean)
                                    .join(" ")}
                                >
                                  <span className="workout-metric-chip-k">Вес</span>
                                  <span className="workout-metric-chip-v">
                                    {showLoggedFact ? m(todo.actual_weight_kg, "кг") : "—"}
                                  </span>
                                </div>
                              ) : (
                                <div className="workout-metric-chip">
                                  <span className="workout-metric-chip-k">Нагрузка</span>
                                  <span className="workout-metric-chip-v">вес тела</span>
                                </div>
                              )}
                              <div
                                className={[
                                  "workout-metric-chip",
                                  currentUser.roles.includes("COACH") &&
                                  doneOnSelected &&
                                  metricActualBelowPlan(todo.planned_sets, todo.actual_sets)
                                    ? "workout-metric-chip--below-plan"
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              >
                                <span className="workout-metric-chip-k">Подходы</span>
                                <span className="workout-metric-chip-v">
                                  {showLoggedFact ? m(todo.actual_sets) : "—"}
                                </span>
                              </div>
                              <div
                                className={[
                                  "workout-metric-chip",
                                  currentUser.roles.includes("COACH") &&
                                  doneOnSelected &&
                                  repsBelowPlan(todo, todo.actual_weight_kg, todo.actual_reps)
                                    ? "workout-metric-chip--below-plan"
                                    : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              >
                                <span className="workout-metric-chip-k">Повторы</span>
                                <span className="workout-metric-chip-v">
                                  {showLoggedFact ? m(todo.actual_reps) : "—"}
                                </span>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    {logForDay(todo, localIsoDate(selectedCalendarDate))?.details?.length > 1 ? (
                      <p className="muted workout-task-sets">
                        Подходы: {formatLog(logForDay(todo, localIsoDate(selectedCalendarDate)))}
                      </p>
                    ) : null}
                    {(todo.comments || []).length > 0 ? (
                      <div className="comments-history">
                        <p className="label">Комментарии тренера</p>
                        <ul className="list">
                          {todo.comments.map((commentItem) => (
                            <li key={commentItem.id} className="metric-item">
                              <span>{commentItem.comment_text}</span>
                              <span className="muted">
                                {commentItem.created_at
                                  ? new Date(commentItem.created_at).toLocaleString("ru-RU")
                                  : "-"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {currentUser.roles.includes("COACH") ? (
                      <div className="form">
                        <input
                          value={coachCommentDrafts[todo.id] ?? ""}
                          placeholder="Комментарий тренера"
                          onChange={(e) =>
                            setCoachCommentDrafts({
                              ...coachCommentDrafts,
                              [todo.id]: e.target.value,
                            })
                          }
                        />
                        <button type="button" onClick={() => handleSaveCoachComment(todo.id)}>
                          Сохранить комментарий
                        </button>
                      </div>
                    ) : null}
                    {currentUser.roles.includes("CLIENT") ? (
                      <div
                        className={`client-workout-complete${!doneOnSelected ? " client-workout-complete--actions-only" : ""}`}
                      >
                        {!doneOnSelected ? (
                          <>
                            <button
                              type="button"
                              className="client-workout-submit-btn"
                              disabled={!canCompleteOnSelected}
                              onClick={() => handleCompleteTodo(todo.id)}
                            >
                              Отметить выполненным
                            </button>
                            {!canCompleteOnSelected ? (
                              <p className="muted client-workout-complete-hint">
                                {isLocalCalendarDateAfterToday(selectedCalendarDate)
                                  ? "Тренировку нельзя отметить заранее. Выберите сегодня или прошедший день."
                                  : "Упражнение назначено на другой день."}
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <div className="client-workout-done-box" role="status">
                            <p className="client-workout-done-title">Упражнение отмечено</p>
                          </div>
                        )}
                      </div>
                    ) : null}
                  </li>
                  );
                })}
              </ul>
              {filteredSelectedDateTodos.length === 0 ? (
                <p className="muted">На этот день упражнений нет.</p>
              ) : null}
            </div>
              </section>
            </div>
          </div>
          ) : null}
        </DataCard>
        ) : null}
      </section>
      </main>

    </div>
  );
}

export default App;
