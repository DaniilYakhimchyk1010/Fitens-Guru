import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import WeekStrip from "./WeekStrip";
import { exerciseAllowsExternalWeight } from "../constants/loadTypes";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { DECIMAL_INPUT_PROPS, INT_INPUT_PROPS, decimalOnly, digitsOnly, formatNumber } from "../utils/intInput";
import { logForDay, formatLog, logSets, logVolume, previousLog } from "../utils/workoutLog";
import { dayTitle } from "../utils/dateLabel";
import { Button } from "./ui";
import UserWorkoutsHub from "./workouts/UserWorkoutsHub";
import { estimateMinutes, peekPendingWorkout, plural } from "./workouts/workoutFormat";

const SECTIONS = [
  { id: "plan", label: "План" },
  { id: "mine", label: "Мои тренировки" },
  { id: "public", label: "Общие" },
];

const REST_BETWEEN_SETS_DEFAULT = 90;
const REST_BETWEEN_EXERCISES_DEFAULT = 120;

function fmt(v, unit = "") {
  return v != null && v !== "" ? `${formatNumber(v)}${unit ? ` ${unit}` : ""}` : "—";
}

/** «3 × 10». */
function setsByReps(sets, reps) {
  return `${fmt(sets)} × ${fmt(reps)}`;
}

/** «3 × 10, 40 кг»; без веса — «3 × 10», со своим весом — «3 × 10, вес тела». */
function planLine(todo, bodyweight) {
  const base = setsByReps(todo.planned_sets, todo.planned_reps);
  if (bodyweight) return `${base}, вес тела`;
  return todo.planned_weight_kg != null ? `${base}, ${fmt(todo.planned_weight_kg, "кг")}` : base;
}

function formatClock(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function resolveExercise(todo, exercises = []) {
  if (!todo) return null;
  return (
    exercises.find((e) => String(e.id) === String(todo.exercise_id)) || {
      id: todo.exercise_id,
      muscle_group: todo.exercise_muscle_group,
      load_type: todo.exercise_load_type,
      name: todo.exercise_name || todo.title,
    }
  );
}

function isCardioTodo(todo, exercises = []) {
  const ex = resolveExercise(todo, exercises);
  const loadType = String(ex?.load_type || todo?.exercise_load_type || "").toLowerCase();
  if (loadType === "cardio") return true;
  const mg = String(ex?.muscle_group || todo?.exercise_muscle_group || "").toLowerCase();
  if (mg === "cardio") return true;
  const name = `${todo?.exercise_name || ""} ${todo?.title || ""}`.toLowerCase();
  return /кардио|cardio|бег|вело|elliptical|эллипс|плаван|гребл|hiit|ходьба|скакал/.test(
    name
  );
}

function isBodyweightTodo(todo, exercises = []) {
  const ex = resolveExercise(todo, exercises);
  const loadType = String(ex?.load_type || todo?.exercise_load_type || "").toLowerCase();
  return loadType === "bodyweight";
}

function todoAllowsExternalWeight(todo, exercises = []) {
  return exerciseAllowsExternalWeight(resolveExercise(todo, exercises));
}

/** Цель кардио в секундах: reps≥120 → секунды, иначе минуты × подходы. */
function cardioTargetSeconds(todo) {
  const reps = Number(todo?.planned_reps);
  const sets = Number(todo?.planned_sets);
  const rounds = Number.isInteger(sets) && sets > 0 ? sets : 1;
  if (Number.isFinite(reps) && reps > 0) {
    const per = reps >= 120 ? reps : reps * 60;
    return Math.min(Math.max(Math.round(per * rounds), 30), 3 * 60 * 60);
  }
  return 10 * 60;
}

function notifyTimerEnd() {
  try {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([120, 60, 120]);
    }
  } catch {
    /* ignore */
  }
}

function setCountForTodo(todo) {
  const n = Number(todo?.planned_sets);
  if (Number.isInteger(n) && n > 0) return Math.min(n, 12);
  return 3;
}

function buildSetsDraft(todo, existing, allowsWeight = true) {
  if (Array.isArray(existing?.sets) && existing.sets.length > 0) {
    if (!allowsWeight) {
      return {
        ...existing,
        sets: existing.sets.map((row) => ({ ...row, weightKg: "" })),
        actualWeightKg: "",
      };
    }
    return existing;
  }
  const count = setCountForTodo(todo);
  const weight =
    allowsWeight && todo.planned_weight_kg != null ? String(Number(todo.planned_weight_kg)) : "";
  const reps = todo.planned_reps != null ? String(todo.planned_reps) : "";
  return {
    ...existing,
    sets: Array.from({ length: count }, () => ({
      weightKg: weight,
      reps,
      done: false,
    })),
  };
}

function currentSetIndex(sets) {
  const idx = (sets || []).findIndex((s) => !s.done);
  return idx;
}

const exercisesLabel = (n) => `${n} ${plural(n, "упражнение", "упражнения", "упражнений")}`;

/** Примерная длительность упражнений, мин. */
function estimateTodosMinutes(todos, exercises) {
  return estimateMinutes(
    todos.map((t) =>
      isCardioTodo(t, exercises)
        ? { loadType: "cardio", sets: 1, reps: cardioTargetSeconds(t) / 60 }
        : { sets: t.planned_sets, reps: t.planned_reps }
    )
  );
}

export function CheckIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

/** Строка упражнения: миниатюра или номер, название, нагрузка или результат. */
function ExerciseRow({ todo, index, meta, done, onClick }) {
  const thumb = normalizeMediaUrl(todo.exercise_media_image_url);
  return (
    <li>
      <button type="button" className={`fx-ex-card${done ? " is-done" : ""}`} onClick={onClick} disabled={!onClick}>
        <span className="fx-ex-card__thumb" aria-hidden="true">
          {thumb ? <img src={thumb} alt="" /> : <span>{index + 1}</span>}
        </span>
        <span className="fx-ex-card__body">
          <strong>{todo.exercise_name || todo.title}</strong>
          <span className="muted">{meta}</span>
        </span>
        {done ? (
          <span className="fx-ex-card__check">
            <CheckIcon />
            <span className="visually-hidden">Выполнено</span>
          </span>
        ) : null}
      </button>
    </li>
  );
}

function RestTimer({ label, subtitle = "", secondsLeft, totalSeconds, onSkip, onAdd15, onSub15 }) {
  const total = Math.max(totalSeconds || secondsLeft || 1, 1);
  const pct = Math.max(0, Math.min(100, Math.round((secondsLeft / total) * 100)));
  return (
    <div className="fx-rest" role="group" aria-label={label}>
      <div className="fx-rest__track" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="fx-rest__main">
        <span className="fx-rest__clock" role="timer">{formatClock(secondsLeft)}</span>
        <span className="fx-rest__copy">
          <strong>{label}</strong>
          {subtitle ? <span className="muted">{subtitle}</span> : null}
        </span>
      </div>
      <div className="fx-rest__actions">
        <button type="button" className="fx-timer__ghost" onClick={onSub15} aria-label="Меньше на 15 секунд">
          −15 с
        </button>
        <button type="button" className="fx-timer__ghost" onClick={onAdd15} aria-label="Больше на 15 секунд">
          +15 с
        </button>
        <button type="button" className="fx-timer__ghost fx-rest__skip" onClick={onSkip}>
          Пропустить
        </button>
      </div>
    </div>
  );
}

/** Итог тренировки после последнего упражнения или кнопки «Завершить». */
function WorkoutSummary({ summary, onClose }) {
  const facts = [
    { label: plural(summary.exercises, "Упражнение", "Упражнения", "Упражнений"), value: summary.exercises },
    summary.sets ? { label: plural(summary.sets, "Подход", "Подхода", "Подходов"), value: summary.sets } : null,
    summary.volume ? { label: "Поднято, кг", value: formatNumber(Math.round(summary.volume)) } : null,
    { label: plural(summary.minutes, "Минута", "Минуты", "Минут"), value: summary.minutes },
  ].filter(Boolean);
  return (
    <section className="fx-summary" aria-labelledby="fx-summary-title">
      <h2 id="fx-summary-title">Тренировка завершена</h2>
      <dl>
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
      <Button variant="primary" block onClick={onClose}>
        Готово
      </Button>
    </section>
  );
}

function CardioTimer({
  secondsLeft,
  totalSeconds,
  running,
  onToggle,
  onReset,
  onAdd60,
  onFinish,
  canFinish,
}) {
  const total = Math.max(totalSeconds || secondsLeft || 1, 1);
  const pct = Math.max(0, Math.min(100, Math.round((secondsLeft / total) * 100)));
  const done = secondsLeft <= 0;
  return (
    <div className="fx-timer fx-timer--cardio" aria-label="Таймер кардио">
      <div
        className="fx-timer__ring fx-timer__ring--lg"
        style={{ "--progress": `${done ? 100 : pct}%` }}
        aria-hidden="true"
      >
        <span>{done ? "Готово" : formatClock(secondsLeft)}</span>
      </div>
      <p className="muted fx-timer__sub">
        Цель {formatClock(totalSeconds)}, {running ? "идёт" : done ? "завершено" : "пауза"}
      </p>
      <div className="fx-timer__actions">
        <button type="button" className="fx-timer__ghost" onClick={onAdd60} disabled={done}>
          +1 мин
        </button>
        <button type="button" className="fx-timer__ghost" onClick={onReset}>
          Сброс
        </button>
        <button
          type="button"
          className="client-workout-submit-btn"
          onClick={done ? onFinish : onToggle}
          disabled={done ? !canFinish : false}
        >
          {done ? "Завершить" : running ? "Пауза" : "Старт"}
        </button>
      </div>
      {!done && canFinish ? (
        <button type="button" className="link-btn" onClick={onFinish}>
          Закончить раньше
        </button>
      ) : null}
    </div>
  );
}

export default function ClientWorkoutHub({
  weekDates,
  selectedCalendarDate,
  selectedDay,
  isDayDone,
  isDayPlanned,
  nextWorkoutTitle = "",
  hasCoach = false,
  onSelectDate,
  onGoToday,
  todos: dayTodos,
  missedTodos = [],
  allTodos = [],
  isFutureDate,
  todoDrafts,
  onTodoDraftChange,
  onCompleteTodo,
  canCompleteTodo,
  isTodoDone,
  onOpenInstruction,
  canSelfPlan = false,
  exercises = [],
  onPlanChanged,
}) {
  const [sessionActive, setSessionActive] = useState(false);
  const [activeExerciseId, setActiveExerciseId] = useState("");
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(REST_BETWEEN_SETS_DEFAULT);
  const [restPhase, setRestPhase] = useState(null); // set | exercise
  // Отдых между подходами, который выбрал человек: −15 и +15 запоминаются до конца тренировки.
  const [setRest, setSetRest] = useState(REST_BETWEEN_SETS_DEFAULT);
  const [summary, setSummary] = useState(null);
  const session = useRef({ startedAt: 0, exercises: 0, sets: 0, volume: 0 });
  const [queuedExerciseId, setQueuedExerciseId] = useState("");
  const [cardioLeft, setCardioLeft] = useState(0);
  const [cardioTotal, setCardioTotal] = useState(0);
  const [cardioRunning, setCardioRunning] = useState(false);
  // Открыли ссылку на тренировку — сразу показываем раздел, где она откроется.
  const [section, setSection] = useState(() => (peekPendingWorkout() ? "public" : "plan"));
  const [creating, setCreating] = useState(false);
  const stopCreating = useCallback(() => setCreating(false), []);

  // Пропущенные упражнения — отдельная тренировка: выполненные сразу уходят в план дня, поэтому держим их id.
  const [missedIds, setMissedIds] = useState(null);
  const todos = useMemo(
    () => (missedIds ? allTodos.filter((t) => missedIds.includes(t.id)) : dayTodos),
    [missedIds, allTodos, dayTodos]
  );
  const pendingTodos = useMemo(
    () => todos.filter((t) => !isTodoDone(t)),
    [todos, isTodoDone]
  );
  const doneCount = todos.length - pendingTodos.length;
  const planPct =
    todos.length === 0 ? 0 : Math.round((doneCount / todos.length) * 100);
  const doneMeta = (todo) => {
    const log = logForDay(todo, selectedDay);
    if (isCardioTodo(todo, exercises)) return `${fmt(log?.reps ?? todo.actual_reps)} мин`;
    return formatLog(log || { weight: todo.actual_weight_kg, sets: todo.actual_sets, reps: todo.actual_reps });
  };
  const planMeta = (todo) =>
    isCardioTodo(todo, exercises)
      ? `${formatNumber(Math.round(cardioTargetSeconds(todo) / 60))} мин`
      : planLine(todo, isBodyweightTodo(todo, exercises));
  const canStart =
    !isFutureDate && pendingTodos.some((t) => canCompleteTodo(t));

  const activeTodo = useMemo(
    () => todos.find((t) => String(t.id) === String(activeExerciseId)) || null,
    [todos, activeExerciseId]
  );
  const queuedTodo = useMemo(
    () => todos.find((t) => String(t.id) === String(queuedExerciseId)) || null,
    [todos, queuedExerciseId]
  );
  const activeIsCardio = Boolean(
    activeTodo && isCardioTodo(activeTodo, exercises)
  );

  useEffect(() => {
    if (restSeconds <= 0) return undefined;
    const id = window.setInterval(() => {
      setRestSeconds((s) => {
        if (s <= 1) {
          notifyTimerEnd();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restSeconds > 0]);

  useEffect(() => {
    if (!cardioRunning || cardioLeft <= 0) return undefined;
    const id = window.setInterval(() => {
      setCardioLeft((s) => {
        if (s <= 1) {
          setCardioRunning(false);
          notifyTimerEnd();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cardioRunning, cardioLeft > 0]);

  useEffect(() => {
    resetSession();
    setSummary(null);
  }, [selectedDay]);

  // Во время тренировки меню и шапка не нужны: экран занимают подходы (DESIGN_RULES.md, 5.2).
  useEffect(() => {
    document.body.classList.toggle("workout-active", sessionActive);
    window.scrollTo(0, 0);
    return () => document.body.classList.remove("workout-active");
  }, [sessionActive, activeExerciseId]);

  useEffect(() => {
    if (restSeconds > 0 || !queuedExerciseId || restPhase !== "exercise") return;
    const next = todos.find((t) => String(t.id) === String(queuedExerciseId));
    setQueuedExerciseId("");
    setRestPhase(null);
    if (next && !isTodoDone(next)) openExercise(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restSeconds, queuedExerciseId, restPhase]);

  function startRest(phase, seconds, nextTodo = null) {
    const sec = Math.max(15, Number(seconds) || REST_BETWEEN_SETS_DEFAULT);
    setRestPhase(phase);
    setRestTotal(sec);
    setRestSeconds(sec);
    setQueuedExerciseId(nextTodo ? String(nextTodo.id) : "");
  }

  function skipRest() {
    const nextId = queuedExerciseId;
    const phase = restPhase;
    setRestSeconds(0);
    setRestPhase(null);
    setQueuedExerciseId("");
    if (phase === "exercise" && nextId) {
      const next = todos.find((t) => String(t.id) === String(nextId));
      if (next && !isTodoDone(next)) openExercise(next);
    }
  }

  function adjustRest(delta) {
    const next = Math.max(0, restSeconds + delta);
    setRestSeconds(next);
    setRestTotal((t) => Math.max(next, t + delta, 15));
    if (restPhase === "set") setSetRest((s) => Math.min(600, Math.max(15, s + delta)));
  }

  function ensureSets(todo) {
    const allowsWeight = todoAllowsExternalWeight(todo, exercises);
    const draft = todoDrafts[todo.id];
    if (!Array.isArray(draft?.sets) || draft.sets.length === 0 || !allowsWeight) {
      const next = buildSetsDraft(todo, draft, allowsWeight);
      onTodoDraftChange(todo.id, next);
      return next;
    }
    return draft;
  }

  function updateSet(todo, setIndex, patch) {
    const draft = ensureSets(todo);
    const sets = draft.sets.map((row, i) =>
      i === setIndex ? { ...row, ...patch } : row
    );
    onTodoDraftChange(todo.id, { ...draft, sets });
  }

  function toggleSetDone(todo, setIndex) {
    const draft = ensureSets(todo);
    const row = draft.sets[setIndex];
    const nextDone = !row.done;
    updateSet(todo, setIndex, { done: nextDone });
    if (nextDone) {
      const remaining = draft.sets.filter((s, i) => i !== setIndex && !s.done).length;
      if (remaining === 0) {
        setRestSeconds(0);
        setRestPhase(null);
      } else {
        startRest("set", setRest);
      }
    }
  }

  function initCardio(todo) {
    const total = cardioTargetSeconds(todo);
    setCardioTotal(total);
    setCardioLeft(total);
    setCardioRunning(false);
  }

  function openExercise(todo) {
    if (!todo) return;
    setRestSeconds(0);
    setRestPhase(null);
    setQueuedExerciseId("");
    if (isCardioTodo(todo, exercises)) {
      initCardio(todo);
    } else if (!isTodoDone(todo)) {
      ensureSets(todo);
      setCardioRunning(false);
      setCardioLeft(0);
    }
    setActiveExerciseId(String(todo.id));
  }

  function backToSessionList() {
    setActiveExerciseId("");
    setCardioRunning(false);
  }

  function startSession(list, ids = null) {
    const first = list.find((t) => canCompleteTodo(t));
    if (!first) return;
    setMissedIds(ids);
    session.current = { startedAt: Date.now(), exercises: 0, sets: 0, volume: 0 };
    setSessionActive(true);
    openExercise(first);
  }

  function resetSession() {
    setSessionActive(false);
    setMissedIds(null);
    setActiveExerciseId("");
    setRestSeconds(0);
    setRestPhase(null);
    setQueuedExerciseId("");
    setCardioRunning(false);
    setCardioLeft(0);
  }

  /** Закончить тренировку: если что-то выполнено, показать итог. */
  function endSession() {
    const { startedAt, ...done } = session.current;
    resetSession();
    if (done.exercises > 0) {
      setSummary({ ...done, minutes: Math.max(1, Math.round((Date.now() - startedAt) / 60000)) });
    }
  }

  async function finishExercise(todo) {
    let result;
    if (isCardioTodo(todo, exercises)) {
      // Считаем время, которое человек действительно занимался, а не весь план.
      const worked = (cardioTotal || cardioTargetSeconds(todo)) - cardioLeft;
      result = { actualSets: 1, actualReps: Math.max(1, Math.round(worked / 60)) };
    } else {
      const done = ensureSets(todo).sets.filter((s) => s.done);
      result = { sets: done.map((s) => ({ weightKg: s.weightKg || null, reps: s.reps || null })) };
    }
    if (!(await onCompleteTodo(todo.id, result))) return;
    const s = session.current;
    s.exercises += 1;
    if (result.sets) {
      s.sets += result.sets.length;
      s.volume += logVolume({ details: result.sets.map((x) => ({ weight: x.weightKg, reps: x.reps })) });
    }
    setCardioRunning(false);
    setCardioLeft(0);
    const next = pendingTodos.find(
      (t) => String(t.id) !== String(todo.id) && canCompleteTodo(t)
    );
    if (next) {
      setActiveExerciseId("");
      startRest(
        "exercise",
        REST_BETWEEN_EXERCISES_DEFAULT,
        next
      );
    } else {
      endSession();
    }
  }

  const showExerciseScreen = sessionActive && activeTodo;
  const showBetweenExerciseRest =
    sessionActive &&
    !activeTodo &&
    restPhase === "exercise" &&
    restSeconds > 0;

  return (
    <div id="app-section-workouts" className="client-hub lyfta-hub fx-home">
      {!showExerciseScreen && !summary ? (
        <>
          {!sessionActive ? (
            <div className="uw-tabs" role="tablist" aria-label="Тренировки">
              {SECTIONS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={section === s.id}
                  className={`ui-raw uw-tabs__item${section === s.id ? " is-on" : ""}`}
                  onClick={() => setSection(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : null}
          {section === "plan" && !sessionActive ? (
            <WeekStrip
              weekDates={weekDates}
              selectedDate={selectedCalendarDate}
              isDayDone={isDayDone}
              isDayPlanned={isDayPlanned}
              onSelectDate={onSelectDate}
              onGoToday={onGoToday}
              title="Неделя"
            />
          ) : null}
        </>
      ) : null}

      {summary ? (
        <WorkoutSummary summary={summary} onClose={() => setSummary(null)} />
      ) : section !== "plan" ? (
        <UserWorkoutsHub
          section={section}
          onSectionChange={setSection}
          exercises={exercises}
          canSelfPlan={canSelfPlan}
          startCreating={creating}
          onCreatingHandled={stopCreating}
          onPlanChanged={onPlanChanged}
        />
      ) : !sessionActive ? (
        <section className="lyfta-home" aria-label="Старт тренировки">
          <div className="fx-day-head">
            <h2 className="fx-day-head__title">{dayTitle(selectedCalendarDate)}</h2>
            {todos.length > 0 ? (
              <p className="muted">
                {pendingTodos.length === 0
                  ? `Тренировка выполнена: ${exercisesLabel(todos.length)}`
                  : doneCount > 0
                    ? `Осталось ${exercisesLabel(pendingTodos.length)}`
                    : `${exercisesLabel(todos.length)}, около ${estimateTodosMinutes(todos, exercises)} мин`}
              </p>
            ) : null}
          </div>

          {todos.length === 0 ? (
            <div className="fx-rest-day">
              <p>
                {nextWorkoutTitle
                  ? "Тренировки в этот день нет"
                  : hasCoach && !canSelfPlan
                    ? "Тренер ещё не составил план"
                    : "Плана пока нет"}
              </p>
              {nextWorkoutTitle ? <p className="muted">Следующая: {nextWorkoutTitle}</p> : null}
              {canSelfPlan ? (
                <div className="uw-toolbar">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setSection("mine");
                      setCreating(true);
                    }}
                  >
                    Собрать тренировку
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <ul className="fx-ex-cards">
              {todos.map((todo, index) => {
                const done = isTodoDone(todo);
                return (
                  <ExerciseRow
                    key={todo.id}
                    todo={todo}
                    index={index}
                    done={done}
                    meta={done ? doneMeta(todo) : planMeta(todo)}
                    onClick={todo.exercise_id ? () => onOpenInstruction(todo) : undefined}
                  />
                );
              })}
            </ul>
          )}

          {missedTodos.length > 0 ? (
            <section className="fx-missed" aria-labelledby="fx-missed-title">
              <div className="fx-missed__head">
                <h3 id="fx-missed-title">Пропущено раньше</h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => startSession(missedTodos, missedTodos.map((t) => t.id))}
                >
                  Выполнить
                </Button>
              </div>
              <ul className="fx-ex-cards">
                {missedTodos.map((todo, index) => (
                  <ExerciseRow
                    key={todo.id}
                    todo={todo}
                    index={index}
                    meta={planMeta(todo)}
                    onClick={todo.exercise_id ? () => onOpenInstruction(todo) : undefined}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          {canStart ? (
            <div className="fx-home__cta">
              <button type="button" className="client-workout-submit-btn lyfta-home__start" onClick={() => startSession(pendingTodos)}>
                {doneCount > 0 ? "Продолжить тренировку" : "Начать тренировку"}
              </button>
            </div>
          ) : isFutureDate && todos.length > 0 ? (
            <p className="muted fx-day-note">Отметить упражнения можно будет в день тренировки.</p>
          ) : null}
        </section>
      ) : showBetweenExerciseRest ? (
        <section className="fx-between-rest" aria-label="Отдых между упражнениями">
          <p className="muted">Дальше</p>
          <h2>{queuedTodo ? queuedTodo.exercise_name || queuedTodo.title : "Следующее упражнение"}</h2>
          {queuedTodo ? <p className="muted">{planMeta(queuedTodo)}</p> : null}
          <RestTimer
            label="Отдых"
            secondsLeft={restSeconds}
            totalSeconds={restTotal}
            onSkip={skipRest}
            onAdd15={() => adjustRest(15)}
            onSub15={() => adjustRest(-15)}
          />
          <Button variant="text" muted onClick={endSession}>
            Завершить тренировку
          </Button>
        </section>
      ) : showExerciseScreen ? (
        <ExerciseScreen
          todo={activeTodo}
          done={isTodoDone(activeTodo)}
          canComplete={canCompleteTodo(activeTodo)}
          isCardio={activeIsCardio}
          allowsWeight={todoAllowsExternalWeight(activeTodo, exercises)}
          draft={
            todoDrafts[activeTodo.id] ||
            buildSetsDraft(
              activeTodo,
              todoDrafts[activeTodo.id],
              todoAllowsExternalWeight(activeTodo, exercises)
            )
          }
          result={doneMeta(activeTodo)}
          prev={previousLog(activeTodo, allTodos, selectedDay)}
          restSeconds={restSeconds}
          restTotal={restTotal}
          restPhase={restPhase}
          onSkipRest={skipRest}
          onAddRest15={() => adjustRest(15)}
          onSubRest15={() => adjustRest(-15)}
          cardioLeft={cardioLeft}
          cardioTotal={cardioTotal}
          cardioRunning={cardioRunning}
          onToggleCardio={() => setCardioRunning((v) => !v)}
          onResetCardio={() => {
            initCardio(activeTodo);
          }}
          onAddCardio60={() => {
            setCardioLeft((s) => s + 60);
            setCardioTotal((t) => t + 60);
          }}
          onBack={backToSessionList}
          onOpenInstruction={onOpenInstruction}
          onUpdateSet={(idx, patch) => updateSet(activeTodo, idx, patch)}
          onToggleSet={(idx) => toggleSetDone(activeTodo, idx)}
          onFinish={() => finishExercise(activeTodo)}
        />
      ) : (
        <section className="lyfta-session" aria-label="Тренировка">
          <header className="lyfta-session__bar">
            <div>
              <h3>Тренировка</h3>
              <p className="muted">
                Выполнено {doneCount} из {todos.length}
              </p>
            </div>
            <button type="button" className="lyfta-session__finish" onClick={endSession}>
              Завершить
            </button>
          </header>

          <div className="fx-progress-banner__track" aria-hidden="true">
            <i style={{ width: `${planPct}%` }} />
          </div>

          <ul className="fx-ex-cards">
            {todos.map((todo, index) => {
              const done = isTodoDone(todo);
              const setsDone = (todoDrafts[todo.id]?.sets || []).filter((s) => s.done).length;
              return (
                <ExerciseRow
                  key={todo.id}
                  todo={todo}
                  index={index}
                  done={done}
                  meta={
                    done
                      ? doneMeta(todo)
                      : setsDone > 0
                        ? `Выполнено подходов: ${setsDone} из ${setCountForTodo(todo)}`
                        : planMeta(todo)
                  }
                  onClick={() => openExercise(todo)}
                />
              );
            })}
          </ul>
        </section>
      )}

    </div>
  );
}

function ExerciseScreen({
  todo,
  done,
  canComplete,
  isCardio = false,
  allowsWeight = true,
  draft,
  result,
  prev,
  restSeconds,
  restTotal,
  restPhase,
  onSkipRest,
  onAddRest15,
  onSubRest15,
  cardioLeft,
  cardioTotal,
  cardioRunning,
  onToggleCardio,
  onResetCardio,
  onAddCardio60,
  onBack,
  onOpenInstruction,
  onUpdateSet,
  onToggleSet,
  onFinish,
}) {
  const title = todo.exercise_name || todo.title || "Упражнение";
  const sets = draft.sets || [];
  const doneSets = sets.filter((s) => s.done).length;
  const allSetsDone = sets.length > 0 && doneSets === sets.length;
  const hasAnyDone = doneSets > 0;
  const currentIdx = currentSetIndex(sets);
  const hasImage = Boolean(todo.exercise_media_image_url);
  const hasVideo = Boolean(todo.exercise_media_video_url);
  const hasMedia = hasImage || hasVideo;
  const showSetRest = restSeconds > 0 && restPhase === "set" && !done;
  const prevSets = logSets(prev);

  return (
    <section className="lyfta-exercise-screen" aria-label={title}>
      <header className="lyfta-exercise-screen__head">
        <button type="button" className="lyfta-exercise-screen__back" onClick={onBack}>
          ← Все упражнения
        </button>
        <div className="lyfta-exercise-screen__titles">
          <h3>{title}</h3>
          <p className="lyfta-exercise-screen__counter">
            {done
              ? "Выполнено"
              : isCardio
                ? "Кардио"
                : allSetsDone
                  ? "Все подходы выполнены"
                  : `Подход ${doneSets + 1} из ${sets.length || setCountForTodo(todo)}`}
          </p>
        </div>
        {todo.exercise_id ? (
          <button
            type="button"
            className="lyfta-exercise-screen__info"
            onClick={() => onOpenInstruction(todo)}
            title="Инструкция"
            aria-label="Инструкция"
          >
            i
          </button>
        ) : (
          <span className="lyfta-exercise-screen__info-spacer" aria-hidden="true" />
        )}
      </header>

      <div className="lyfta-exercise-screen__plan">
        {isCardio ? (
          <span>План: {formatClock(cardioTargetSeconds(todo))}</span>
        ) : (
          <span>План: {planLine(todo, !allowsWeight)}</span>
        )}
        {prev ? (
          <span className="lyfta-ex__prev">
            Прошлый раз:{" "}
            {isCardio ? `${fmt(prev.reps)} мин` : formatLog(prev)}
          </span>
        ) : null}
      </div>

      {hasMedia ? (
        <button
          type="button"
          className="lyfta-exercise-screen__media"
          onClick={() => onOpenInstruction(todo)}
        >
          {hasImage ? (
            <img src={normalizeMediaUrl(todo.exercise_media_image_url)} alt="" />
          ) : (
            <span className="lyfta-exercise-screen__media-fallback">Видео</span>
          )}
          <span className="lyfta-exercise-screen__media-label">Открыть инструкцию</span>
        </button>
      ) : null}

      <div className="lyfta-exercise-screen__body">
        {done ? (
          <div className="lyfta-exercise-screen__done-card">
            <p className="label">Результат</p>
            <p>{result}</p>
          </div>
        ) : isCardio ? (
          <CardioTimer
            secondsLeft={cardioLeft}
            totalSeconds={cardioTotal}
            running={cardioRunning}
            onToggle={onToggleCardio}
            onReset={onResetCardio}
            onAdd60={onAddCardio60}
            onFinish={onFinish}
            canFinish={canComplete}
          />
        ) : (
          <div
            className={`lyfta-sets lyfta-sets--screen${
              allowsWeight ? "" : " lyfta-sets--bodyweight"
            }`}
            role="table"
            aria-label="Подходы"
          >
            <div className="lyfta-sets__row lyfta-sets__row--head" role="row">
              <span>№</span>
              <span className="lyfta-sets__prev">Прошлый раз</span>
              {allowsWeight ? <span>Вес, кг</span> : null}
              <span>Повторы</span>
              <span className="visually-hidden">Выполнен</span>
            </div>
            {sets.map((row, idx) => {
              const isCurrent = !done && canComplete && idx === currentIdx;
              return (
                <div
                  key={`${todo.id}-set-${idx}`}
                  className={`lyfta-sets__row${row.done ? " is-done" : ""}${
                    isCurrent ? " is-current" : ""
                  }`}
                  role="row"
                >
                  <span className="lyfta-sets__num">{idx + 1}</span>
                  <span className="muted lyfta-sets__prev">
                    {prevSets[idx]
                      ? allowsWeight
                        ? `${fmt(prevSets[idx].weight)} × ${fmt(prevSets[idx].reps)}`
                        : fmt(prevSets[idx].reps)
                      : "—"}
                  </span>
                  {allowsWeight ? (
                    <input
                      {...DECIMAL_INPUT_PROPS}
                      aria-label={`Вес подхода ${idx + 1}, кг`}
                      value={String(row.weightKg ?? "").replace(".", ",")}
                      disabled={!canComplete}
                      onChange={(e) => onUpdateSet(idx, { weightKg: decimalOnly(e.target.value) })}
                    />
                  ) : null}
                  <input
                    {...INT_INPUT_PROPS}
                    min="0"
                    aria-label={`Повторы подхода ${idx + 1}`}
                    value={row.reps}
                    disabled={!canComplete}
                    onChange={(e) => onUpdateSet(idx, { reps: digitsOnly(e.target.value) })}
                  />
                  <button
                    type="button"
                    className={`lyfta-sets__check${row.done ? " is-on" : ""}`}
                    aria-pressed={row.done}
                    aria-label={`Подход ${idx + 1} выполнен`}
                    disabled={!canComplete}
                    onClick={() => onToggleSet(idx)}
                  >
                    <CheckIcon />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {(todo.comments || []).length > 0 ? (
          <div className="client-exercise-card__comments lyfta-exercise-screen__notes">
            <p className="label">Комментарии тренера</p>
            <ul>
              {todo.comments.map((c) => (
                <li key={c.id}>{c.comment_text}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <footer className="lyfta-exercise-screen__footer">
        {showSetRest ? (
          <RestTimer
            label="Отдых"
            subtitle={`Дальше подход ${doneSets + 1}`}
            secondsLeft={restSeconds}
            totalSeconds={restTotal}
            onSkip={onSkipRest}
            onAdd15={onAddRest15}
            onSub15={onSubRest15}
          />
        ) : null}
        {done ? (
          <button type="button" className="client-workout-submit-btn" onClick={onBack}>
            Все упражнения
          </button>
        ) : isCardio ? (
          null
        ) : (
          <button
            type="button"
            className={`client-workout-submit-btn${
              allSetsDone ? " lyfta-exercise-screen__finish--ready" : ""
            }`}
            disabled={!canComplete || !hasAnyDone}
            onClick={onFinish}
          >
            Завершить упражнение
          </button>
        )}
      </footer>
    </section>
  );
}
