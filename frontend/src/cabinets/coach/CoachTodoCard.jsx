import { exerciseAllowsExternalWeight } from "../../constants/loadTypes";
import { formatNumber } from "../../utils/intInput";
import {
  localIsoDate,
  metricActualBelowPlan,
  repsBelowPlan,
  todoHasUnderplannedActuals,
  todoIsCompletedOnCalendarDate,
} from "../../utils/workoutCalendar";
import { formatLog, logForDay } from "../../utils/workoutLog";

const fmt = (value, unit = "") =>
  value != null && value !== "" ? `${formatNumber(value)}${unit ? ` ${unit}` : ""}` : "—";

/** Упражнение клиента глазами тренера: план рядом с результатом, комментарий и удаление. */
export default function CoachTodoCard({
  todo,
  date,
  comment,
  onCommentChange,
  onSaveComment,
  onDelete,
  onOpenInstruction,
}) {
  const done = todoIsCompletedOnCalendarDate(todo, date);
  const isUnderplanned = todoHasUnderplannedActuals(todo, date);
  const allowsWeight = exerciseAllowsExternalWeight({
    load_type: todo.exercise_load_type,
    muscle_group: todo.exercise_muscle_group,
  });
  const log = logForDay(todo, localIsoDate(date));
  const text = comment.trim();

  return (
    <li
      className={[
        "metric-item",
        "workout-task-card",
        isUnderplanned ? "workout-task-card--underplanned" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="metric-head workout-task-head">
        <strong className="workout-task-title">
          {todo.exercise_name || todo.title}
        </strong>
        <div className="workout-task-head-badges">
          {isUnderplanned ? (
            <span className="coach-underplanned-badge" title="Результат ниже плана">
              Ниже плана
            </span>
          ) : null}
          <span
            className={`status-pill ${
              done ? "status-done" : "status-pending"
            }`}
          >
            {done ? "Выполнено" : "Не выполнено"}
          </span>
          <button
            type="button"
            className="danger-btn workout-task-delete-btn"
            onClick={onDelete}
          >
            Удалить из плана
          </button>
        </div>
      </div>
      {todo.exercise_id ? (
        <button
          type="button"
          className="link-btn"
          onClick={onOpenInstruction}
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
                  {fmt(todo.planned_weight_kg, "кг")}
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
              <span className="workout-metric-chip-v">{fmt(todo.planned_sets)}</span>
            </div>
            <div className="workout-metric-chip">
              <span className="workout-metric-chip-k">Повторы</span>
              <span className="workout-metric-chip-v">{fmt(todo.planned_reps)}</span>
            </div>
          </div>
        </div>
        <div className="workout-metrics-col workout-metrics-col--actual">
          <p className="workout-metrics-col-label">Результат</p>
          <div className="workout-metric-chips">
            {allowsWeight ? (
              <div
                className={[
                  "workout-metric-chip",
                  done &&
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
                  {done ? fmt(todo.actual_weight_kg, "кг") : "—"}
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
                done &&
                metricActualBelowPlan(todo.planned_sets, todo.actual_sets)
                  ? "workout-metric-chip--below-plan"
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="workout-metric-chip-k">Подходы</span>
              <span className="workout-metric-chip-v">
                {done ? fmt(todo.actual_sets) : "—"}
              </span>
            </div>
            <div
              className={[
                "workout-metric-chip",
                done &&
                repsBelowPlan(todo, todo.actual_weight_kg, todo.actual_reps)
                  ? "workout-metric-chip--below-plan"
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="workout-metric-chip-k">Повторы</span>
              <span className="workout-metric-chip-v">
                {done ? fmt(todo.actual_reps) : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>
      {log?.details?.length > 1 ? (
        <p className="muted workout-task-sets">
          Подходы: {formatLog(log)}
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
      <div className="form">
        <input
          value={comment}
          maxLength={2000}
          placeholder="Комментарий придёт клиенту в чат"
          aria-label="Комментарий для клиента"
          onChange={(e) => onCommentChange(e.target.value)}
        />
        <button type="button" disabled={!text || text === String(todo.coach_comment ?? "").trim()} onClick={onSaveComment}>
          Отправить комментарий
        </button>
      </div>
    </li>
  );
}
