import { useId, useState } from "react";
import { Button, Field, StatusBadge } from "../../../components/ui";
import { exerciseAllowsExternalWeight } from "../../../constants/loadTypes";
import { formatNumber } from "../../../utils/intInput";
import {
  agendaLoad,
  isLocalCalendarDateAfterToday,
  localIsoDate,
  metricActualBelowPlan,
  repsBelowPlan,
  todoHasUnderplannedActuals,
  todoIsCompletedOnCalendarDate,
} from "../../../utils/workoutCalendar";
import { formatLog, logForDay } from "../../../utils/workoutLog";

const fmt = (value, unit = "") => (value != null && value !== "" ? `${formatNumber(value)}${unit}` : "—");

function statusOf(todo, date, done) {
  if (done) return todoHasUnderplannedActuals(todo, date) ? ["warn", "Ниже плана"] : ["ok", "Выполнено"];
  return ["neutral", isLocalCalendarDateAfterToday(date) ? "Впереди" : "Не выполнено"];
}

/** Упражнение в плане клиента: строка с итогом, по нажатию — план и результат, комментарий и удаление. */
export default function PlanTask({ todo, date, comment, onCommentChange, onSaveComment, onDelete, onOpenInstruction }) {
  const bodyId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const done = todoIsCompletedOnCalendarDate(todo, date);
  const [tone, status] = statusOf(todo, date, done);
  const log = logForDay(todo, localIsoDate(date));
  const saved = String(todo.coach_comment ?? "").trim();
  // Текущий комментарий уже стоит в поле, в истории — только прежние.
  const history = (todo.comments || []).filter((item) => String(item.comment_text ?? "").trim() !== saved);
  const allowsWeight = exerciseAllowsExternalWeight({
    load_type: todo.exercise_load_type,
    muscle_group: todo.exercise_muscle_group,
  });

  const columns = [
    ...(allowsWeight
      ? [["Вес", fmt(todo.planned_weight_kg, " кг"), fmt(todo.actual_weight_kg, " кг"), metricActualBelowPlan(todo.planned_weight_kg, todo.actual_weight_kg)]]
      : []),
    ["Подходы", fmt(todo.planned_sets), fmt(todo.actual_sets), metricActualBelowPlan(todo.planned_sets, todo.actual_sets)],
    ["Повторы", fmt(todo.planned_reps), fmt(todo.actual_reps), repsBelowPlan(todo, todo.actual_weight_kg, todo.actual_reps)],
  ];

  async function save() {
    setSaving(true);
    try {
      await onSaveComment();
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="cm-task">
      <button type="button" className="ui-raw cm-task__head" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
        <span className="cm-task__text">
          <span className="cm-task__name">{todo.exercise_name || todo.title}</span>
          <span className="cm-note">{agendaLoad(todo, date, done)}</span>
          {saved && !open ? <span className="cm-note cm-task__comment">Ваш комментарий: {saved}</span> : null}
        </span>
        <StatusBadge tone={tone}>{status}</StatusBadge>
        <span className="cm-task__arrow" aria-hidden="true">
          ›
        </span>
      </button>

      <div id={bodyId} className="cm-task__body" hidden={!open}>
        <table className="cm-compare">
          <thead>
            <tr>
              <td />
              {columns.map(([label]) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">План</th>
              {columns.map(([label, plan]) => (
                <td key={label}>{plan}</td>
              ))}
            </tr>
            {done ? (
              <tr>
                <th scope="row">Результат</th>
                {columns.map(([label, , actual, below]) => (
                  <td key={label} className={below ? "is-below" : undefined}>
                    {actual}
                  </td>
                ))}
              </tr>
            ) : null}
          </tbody>
        </table>
        {log?.details?.length > 1 ? <p className="cm-note">По подходам: {formatLog(log)}</p> : null}

        {history.length ? (
          <ul className="cm-comments" aria-label="Прежние комментарии">
            {history.map((item) => (
              <li key={item.id}>
                {item.comment_text}
                {item.created_at ? <span className="cm-note">{new Date(item.created_at).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}

        <Field label="Комментарий для клиента" hint="Придёт в чат с названием упражнения и датой">
          <textarea rows={2} maxLength={2000} value={comment} onChange={(e) => onCommentChange(e.target.value)} />
        </Field>
        <Button variant="secondary" block loading={saving} loadingText="Отправка…" disabled={!comment.trim() || comment.trim() === saved} onClick={save}>
          Отправить комментарий
        </Button>
        <div className="cm-task__links">
          {todo.exercise_id ? (
            <Button variant="text" onClick={onOpenInstruction}>
              Инструкция
            </Button>
          ) : null}
          <Button variant="text" className="cm-task__delete" onClick={onDelete}>
            Удалить из плана
          </Button>
        </div>
      </div>
    </li>
  );
}
