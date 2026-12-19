import { useCallback, useEffect, useMemo, useState } from "react";
import WeekStrip from "./WeekStrip";
import { exerciseAllowsExternalWeight } from "../constants/loadTypes";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { DECIMAL_INPUT_PROPS, INT_INPUT_PROPS, decimalOnly, digitsOnly, formatNumber } from "../utils/intInput";
import { Button } from "./ui";
import UserWorkoutsHub from "./workouts/UserWorkoutsHub";
import { peekPendingWorkout } from "./workouts/workoutFormat";

const SECTIONS = [
  { id: "plan", label: "План" },
  { id: "mine", label: "Мои тренировки" },
  { id: "public", label: "Общие" },
];

const REST_PRESETS = [45, 60, 90, 120, 180];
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

function aggregateSets(sets) {
  const completed = (sets || []).filter((s) => s.done);
  if (completed.length === 0) {
    return { actualWeightKg: "", actualSets: "", actualReps: "" };
  }
  const last = completed[completed.length - 1];
  return {
    actualWeightKg: last.weightKg || "",
    actualSets: String(completed.length),
    actualReps: last.reps || "",
  };
}

function previousForExercise(todo, allTodos) {
  if (!todo) return null;
  const candidates = (allTodos || []).filter((t) => {
    if (String(t.id) === String(todo.id)) return false;
    if (!t.is_completed) return false;
    if (todo.exercise_id && t.exercise_id) {
      return String(t.exercise_id) === String(todo.exercise_id);
    }
    return Boolean(todo.exercise_name) && t.exercise_name === todo.exercise_name;
  });
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    const da = a.completed_at ? new Date(a.completed_at).getTime() : 0;
    const db = b.completed_at ? new Date(b.completed_at).getTime() : 0;
    return db - da;
  });
  const prev = candidates[0];
  return {
    weightKg: prev.actual_weight_kg,
    sets: prev.actual_sets,
    reps: prev.actual_reps,
  };
}

function currentSetIndex(sets) {
  const idx = (sets || []).findIndex((s) => !s.done);
  return idx;
}

function RestTimer({
  label = "Отдых",
  subtitle = "",
  secondsLeft,
  totalSeconds,
  onSkip,
  onAdd15,
  onSub15,
  onPreset,
  activePreset,
}) {
  const total = Math.max(totalSeconds || secondsLeft || 1, 1);
  const pct = Math.max(0, Math.min(100, Math.round((secondsLeft / total) * 100)));
  return (
    <div className="fx-timer fx-timer--rest" role="status" aria-live="polite">
      <div className="fx-timer__main">
        <div
          className="fx-timer__ring"
          style={{ "--progress": `${pct}%` }}
          aria-hidden="true"
        >
          <span>{formatClock(secondsLeft)}</span>
        </div>
        <div className="fx-timer__copy">
          <p className="fx-timer__label">{label}</p>
          {subtitle ? <p className="muted fx-timer__sub">{subtitle}</p> : null}
        </div>
      </div>
      <div className="fx-timer__presets" role="group" aria-label="Длительность отдыха">
        {REST_PRESETS.map((sec) => (
          <button
            key={sec}
            type="button"
            className={`fx-timer__chip${Number(activePreset) === sec ? " is-on" : ""}`}
            onClick={() => onPreset?.(sec)}
          >
            {sec < 60 ? `${sec} с` : `${formatNumber(sec / 60)} мин`}
          </button>
        ))}
      </div>
      <div className="fx-timer__actions">
        <button type="button" className="fx-timer__ghost" onClick={onSub15}>
          −15
        </button>
        <button type="button" className="fx-timer__ghost" onClick={onAdd15}>
          +15
        </button>
        <button type="button" className="client-workout-submit-btn fx-timer__skip" onClick={onSkip}>
          Пропустить
        </button>
      </div>
    </div>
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
          Завершить досрочно
        </button>
      ) : null}
    </div>
  );
}

export default function ClientWorkoutHub({
  weekDates,
  selectedCalendarDate,
  selectedDateLabel,
  isDayDone,
  onSelectDate,
  onGoToday,
  todos,
  allTodos = [],
  selectedTrainingWeekday,
  onSelectTrainingWeekday,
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
  greetingName = "",
  greetingLine = "Здравствуйте",
}) {
  const [sessionActive, setSessionActive] = useState(false);
  const [activeExerciseId, setActiveExerciseId] = useState("");
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(REST_BETWEEN_SETS_DEFAULT);
  const [restPhase, setRestPhase] = useState(null); // set | exercise
  const [restPreset, setRestPreset] = useState(REST_BETWEEN_SETS_DEFAULT);
  const [queuedExerciseId, setQueuedExerciseId] = useState("");
  const [cardioLeft, setCardioLeft] = useState(0);
  const [cardioTotal, setCardioTotal] = useState(0);
  const [cardioRunning, setCardioRunning] = useState(false);
  // Открыли ссылку на тренировку — сразу показываем раздел, где она откроется.
  const [section, setSection] = useState(() => (peekPendingWorkout() ? "public" : "plan"));
  const [creating, setCreating] = useState(false);
  const stopCreating = useCallback(() => setCreating(false), []);

  const pendingTodos = useMemo(
    () => todos.filter((t) => !isTodoDone(t)),
    [todos, isTodoDone]
  );
  const doneCount = todos.length - pendingTodos.length;
  const planPct =
    todos.length === 0 ? 0 : Math.round((doneCount / todos.length) * 100);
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
    setSessionActive(false);
    setActiveExerciseId("");
    setRestSeconds(0);
    setRestPhase(null);
    setQueuedExerciseId("");
    setCardioRunning(false);
    setCardioLeft(0);
  }, [selectedDateLabel]);

  useEffect(() => {
    if (restSeconds > 0 || !queuedExerciseId || restPhase !== "exercise") return;
    const next = todos.find((t) => String(t.id) === String(queuedExerciseId));
    setQueuedExerciseId("");
    setRestPhase(null);
    if (next && !isTodoDone(next)) openExercise(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restSeconds, queuedExerciseId, restPhase]);

  function startRest(phase, seconds, nextTodo = null) {
    const sec = Math.max(15, Number(seconds) || restPreset);
    setRestPhase(phase);
    setRestTotal(sec);
    setRestSeconds(sec);
    setRestPreset(sec);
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
    setRestSeconds((s) => {
      const next = Math.max(0, s + delta);
      setRestTotal((t) => Math.max(next, t, 15));
      return next;
    });
  }

  function applyRestPreset(sec) {
    setRestPreset(sec);
    setRestTotal(sec);
    setRestSeconds(sec);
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
    const agg = aggregateSets(sets);
    onTodoDraftChange(todo.id, { ...draft, sets, ...agg });
  }

  function toggleSetDone(todo, setIndex) {
    const draft = ensureSets(todo);
    const row = draft.sets[setIndex];
    const nextDone = !row.done;
    updateSet(todo, setIndex, { done: nextDone });
    if (nextDone) {
      const remaining = draft.sets.filter((s, i) => i !== setIndex && !s.done).length;
      if (remaining > 0) {
        startRest("set", restPreset || REST_BETWEEN_SETS_DEFAULT);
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

  function startSession() {
    if (!canStart) return;
    setSessionActive(true);
    const first = pendingTodos.find((t) => canCompleteTodo(t));
    if (first) openExercise(first);
    else setActiveExerciseId("");
  }

  function endSession() {
    setSessionActive(false);
    setActiveExerciseId("");
    setRestSeconds(0);
    setRestPhase(null);
    setQueuedExerciseId("");
    setCardioRunning(false);
    setCardioLeft(0);
  }

  async function finishExercise(todo) {
    if (isCardioTodo(todo, exercises)) {
      const minutes = Math.max(1, Math.round((cardioTotal || cardioTargetSeconds(todo)) / 60));
      onTodoDraftChange(todo.id, {
        actualWeightKg: "",
        actualSets: "1",
        actualReps: String(minutes),
        sets: [{ weightKg: "", reps: String(minutes), done: true }],
      });
    } else {
      const draft = ensureSets(todo);
      const agg = aggregateSets(draft.sets);
      onTodoDraftChange(todo.id, { ...draft, ...agg });
    }
    await onCompleteTodo(todo.id);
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
      setActiveExerciseId("");
      setRestSeconds(0);
      setRestPhase(null);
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
      {!showExerciseScreen ? (
        <>
          <header className="fx-home__hello">
            <p className="fx-home__greet">{greetingLine}</p>
            <h2 className="fx-home__name">{greetingName || "Атлет"}</h2>
          </header>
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
          {section === "plan" ? (
            <WeekStrip
              weekDates={weekDates}
              selectedDate={selectedCalendarDate}
              isDayDone={isDayDone}
              onSelectDate={onSelectDate}
              onGoToday={onGoToday}
              title="Неделя"
            />
          ) : null}
        </>
      ) : null}

      {section !== "plan" ? (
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
          <div className="fx-section-head">
            <h3 className="fx-section-title">План</h3>
            <span className="fx-section-meta">{selectedDateLabel}</span>
          </div>

          {todos.length > 0 ? (
            <div className="fx-progress-banner" aria-label="Выполнено за день">
              <div className="fx-progress-banner__top">
                <div>
                  <p className="fx-progress-banner__label">Выполнено</p>
                  <strong>
                    {doneCount} из {todos.length}
                  </strong>
                </div>
              </div>
              <div className="fx-progress-banner__track" aria-hidden="true">
                <i style={{ width: `${planPct}%` }} />
              </div>
            </div>
          ) : null}

          {todos.length === 0 ? (
            <div className="uw-hub">
              <p className="muted fx-empty">На этот день упражнений нет.</p>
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
                const cardio = isCardioTodo(todo, exercises);
                const bodyweight = isBodyweightTodo(todo, exercises);
                const thumb = normalizeMediaUrl(todo.exercise_media_image_url);
                const meta = cardio
                  ? `Кардио, ${formatClock(cardioTargetSeconds(todo))}`
                  : planLine(todo, bodyweight);
                return (
                  <li key={todo.id}>
                    <button
                      type="button"
                      className={`fx-ex-card${done ? " is-done" : ""}${
                        cardio ? " is-cardio" : ""
                      }`}
                      onClick={() =>
                        todo.exercise_id ? onOpenInstruction(todo) : undefined
                      }
                    >
                      <span className="fx-ex-card__thumb" aria-hidden="true">
                        {thumb ? (
                          <img src={thumb} alt="" />
                        ) : (
                          <span>{done ? "✓" : index + 1}</span>
                        )}
                      </span>
                      <span className="fx-ex-card__body">
                        <strong>{todo.exercise_name || todo.title}</strong>
                        <span className="muted">{meta}</span>
                        <span className="fx-ex-card__bar" aria-hidden="true">
                          <i style={{ width: done ? "100%" : "0%" }} />
                        </span>
                      </span>
                      <span className="fx-ex-card__tag">
                        {done ? "Готово" : cardio ? "Кардио" : bodyweight ? "Вес тела" : "Сила"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {todos.length > 0 ? (
            <div className="fx-home__cta">
              <button
                type="button"
                className="client-workout-submit-btn lyfta-home__start"
                disabled={!canStart}
                onClick={startSession}
              >
                {canStart
                  ? doneCount > 0
                    ? "Продолжить"
                    : "Начать тренировку"
                  : isFutureDate
                    ? "Начать можно в день тренировки"
                    : pendingTodos.length === 0
                      ? "Тренировка выполнена"
                      : "Недоступно в этот день"}
              </button>
            </div>
          ) : null}

        </section>
      ) : showBetweenExerciseRest ? (
        <section className="fx-between-rest" aria-label="Отдых между упражнениями">
          <RestTimer
            label="Отдых между упражнениями"
            subtitle={
              queuedTodo
                ? `Далее: ${queuedTodo.exercise_name || queuedTodo.title}`
                : "Следующее упражнение"
            }
            secondsLeft={restSeconds}
            totalSeconds={restTotal}
            activePreset={restPreset}
            onSkip={skipRest}
            onAdd15={() => adjustRest(15)}
            onSub15={() => adjustRest(-15)}
            onPreset={applyRestPreset}
          />
          <button type="button" className="link-btn" onClick={endSession}>
            Завершить тренировку
          </button>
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
          prev={previousForExercise(activeTodo, allTodos)}
          restSeconds={restSeconds}
          restTotal={restTotal}
          restPreset={restPreset}
          restPhase={restPhase}
          onSkipRest={skipRest}
          onAddRest15={() => adjustRest(15)}
          onSubRest15={() => adjustRest(-15)}
          onRestPreset={applyRestPreset}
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

          <div className="fx-progress-banner fx-progress-banner--compact">
            <div className="fx-progress-banner__track" aria-hidden="true">
              <i style={{ width: `${planPct}%` }} />
            </div>
          </div>

          <ul className="fx-ex-cards">
            {todos.map((todo, index) => {
              const done = isTodoDone(todo);
              const cardio = isCardioTodo(todo, exercises);
              const draft = todoDrafts[todo.id] || {};
              const setsDone = Array.isArray(draft.sets)
                ? draft.sets.filter((s) => s.done).length
                : 0;
              const setsTotal = setCountForTodo(todo);
              const thumb = normalizeMediaUrl(todo.exercise_media_image_url);
              const meta = cardio
                ? `Кардио, ${formatClock(cardioTargetSeconds(todo))}`
                : done
                  ? setsByReps(todo.actual_sets, todo.actual_reps)
                  : setsDone > 0
                    ? `Подходы: ${setsDone} из ${setsTotal}`
                    : planLine(todo, isBodyweightTodo(todo, exercises));
              const barPct = done
                ? 100
                : cardio
                  ? 0
                  : Math.round((setsDone / Math.max(setsTotal, 1)) * 100);
              return (
                <li key={todo.id}>
                  <button
                    type="button"
                    className={`fx-ex-card${done ? " is-done" : ""}${
                      cardio ? " is-cardio" : ""
                    }`}
                    onClick={() => openExercise(todo)}
                  >
                    <span className="fx-ex-card__thumb" aria-hidden="true">
                      {thumb ? <img src={thumb} alt="" /> : <span>{done ? "✓" : index + 1}</span>}
                    </span>
                    <span className="fx-ex-card__body">
                      <strong>{todo.exercise_name || todo.title}</strong>
                      <span className="muted">{meta}</span>
                      <span className="fx-ex-card__bar" aria-hidden="true">
                        <i style={{ width: `${barPct}%` }} />
                      </span>
                    </span>
                    <span className="fx-ex-card__tag">{done ? "Готово" : "Открыть"}</span>
                  </button>
                </li>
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
  prev,
  restSeconds,
  restTotal,
  restPreset,
  restPhase,
  onSkipRest,
  onAddRest15,
  onSubRest15,
  onRestPreset,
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
  const cardioReady = isCardio && (cardioLeft <= 0 || done);

  return (
    <section className="lyfta-exercise-screen" aria-label={title}>
      <header className="lyfta-exercise-screen__head">
        <button type="button" className="lyfta-exercise-screen__back" onClick={onBack}>
          ← К списку
        </button>
        <div className="lyfta-exercise-screen__titles">
          <h3>{title}</h3>
          <p className="lyfta-exercise-screen__counter">
            {done
              ? "Выполнено"
              : isCardio
                ? `Кардио, ${formatClock(cardioTotal)}`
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
            {allowsWeight
              ? `${fmt(prev.weightKg, "кг")} × ${fmt(prev.reps)}`
              : `${fmt(prev.reps)} повт.`}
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
            <p>
              {isCardio
                ? `${fmt(todo.actual_reps, "мин")}`
                : allowsWeight
                  ? `${setsByReps(todo.actual_sets, todo.actual_reps)}, ${fmt(todo.actual_weight_kg, "кг")}`
                  : `${setsByReps(todo.actual_sets, todo.actual_reps)}, вес тела`}
            </p>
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
                    {prev
                      ? allowsWeight
                        ? `${fmt(prev.weightKg)} × ${fmt(prev.reps)}`
                        : `${fmt(prev.reps)}`
                      : "—"}
                  </span>
                  {allowsWeight ? (
                    <input
                      {...DECIMAL_INPUT_PROPS}
                      aria-label={`Вес подхода ${idx + 1}, кг`}
                      value={String(row.weightKg ?? "").replace(".", ",")}
                      disabled={!canComplete || showSetRest}
                      onChange={(e) => onUpdateSet(idx, { weightKg: decimalOnly(e.target.value) })}
                    />
                  ) : null}
                  <input
                    {...INT_INPUT_PROPS}
                    min="0"
                    aria-label={`Повторы подхода ${idx + 1}`}
                    value={row.reps}
                    disabled={!canComplete || showSetRest}
                    onChange={(e) => onUpdateSet(idx, { reps: digitsOnly(e.target.value) })}
                  />
                  <button
                    type="button"
                    className={`lyfta-sets__check${row.done ? " is-on" : ""}`}
                    aria-pressed={row.done}
                    aria-label={`Подход ${idx + 1} выполнен`}
                    disabled={!canComplete || showSetRest}
                    onClick={() => onToggleSet(idx)}
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7" />
                    </svg>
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
            label="Отдых между подходами"
            subtitle={`Дальше подход ${doneSets + 1}`}
            secondsLeft={restSeconds}
            totalSeconds={restTotal}
            activePreset={restPreset}
            onSkip={onSkipRest}
            onAdd15={onAddRest15}
            onSub15={onSubRest15}
            onPreset={onRestPreset}
          />
        ) : null}
        {done ? (
          <button type="button" className="client-workout-submit-btn" onClick={onBack}>
            К списку
          </button>
        ) : isCardio ? (
          null
        ) : (
          <button
            type="button"
            className={`client-workout-submit-btn${
              allSetsDone ? " lyfta-exercise-screen__finish--ready" : ""
            }`}
            disabled={!canComplete || !hasAnyDone || showSetRest}
            onClick={onFinish}
          >
            Завершить упражнение
          </button>
        )}
      </footer>
    </section>
  );
}
