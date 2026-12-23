import { monthTitle } from "../../components/ClientMonthCalendar";
import WeekStrip from "../../components/WeekStrip";
import {
  isSameCalendarDay,
  localIsoDate,
  todoIsCompletedOnCalendarDate,
  withDayResult,
} from "../../utils/workoutCalendar";
import CoachTodoCard from "./CoachTodoCard";

export const NO_FILTERS = { status: "all", comment: "all" };

function matchesFilters(todo, date, filters) {
  const done = todoIsCompletedOnCalendarDate(todo, date);
  const hasComment = Boolean(todo.coach_comment) || (todo.comments || []).length > 0;
  return (
    (filters.status === "all" || (filters.status === "completed") === done) &&
    (filters.comment === "all" || (filters.comment === "with_comment") === hasComment)
  );
}

/** Тренировки выбранного клиента: неделя, календарь месяца и упражнения на день. */
export default function CoachWorkoutBoard({
  calendar,
  filters,
  onFiltersChange,
  comments,
  onCommentChange,
  onSaveComment,
  onDeleteTodo,
  onOpenInstruction,
}) {
  const { selectedDate } = calendar;
  const today = new Date();
  const dayTodos = calendar.selectedTodos
    .filter((todo) => matchesFilters(todo, selectedDate, filters))
    .map((todo) => withDayResult(todo, selectedDate));
  const weekBars = calendar.weekDates.map((date) => ({
    date,
    count: calendar.todosOn(date).length,
    label: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"][date.getDay()],
  }));
  const peak = Math.max(1, ...weekBars.map((bar) => bar.count));

  return (
    <>
      <WeekStrip
        weekDates={calendar.weekDates}
        selectedDate={selectedDate}
        isDayDone={calendar.dayIsDone}
        onSelectDate={calendar.selectDate}
        title="Эта неделя"
      />
      <section className="week-strip-card" aria-label="Упражнений по дням">
        <h3 className="week-strip-card__title">Упражнений по дням</h3>
        <div className="hours-bars">
          {weekBars.map((bar) => {
            const heightPct = Math.max(8, Math.round((bar.count / peak) * 100));
            const isPeak = bar.count === peak && bar.count > 0;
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

      <div id="app-section-workouts" className="list-wrap dashboard-section dashboard-section--workouts">
        <div className="workout-board">
          <section className="workout-board__calendar" aria-label="Календарь тренировок">
            <div className="calendar-wrap">
              <div className="calendar-head">
                <button type="button" onClick={() => calendar.goToMonth(-1)}>
                  ‹
                </button>
                <strong>{monthTitle(calendar.cursor)}</strong>
                <button type="button" onClick={() => calendar.goToMonth(1)}>
                  ›
                </button>
              </div>
              <div className="calendar-weekdays">
                {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((weekday) => (
                  <span key={weekday}>{weekday}</span>
                ))}
              </div>
              <div className="calendar-grid">
                {calendar.monthCells.map((cell) =>
                  !cell.date ? (
                    <div key={cell.key} className="calendar-cell empty" />
                  ) : (
                    <button
                      key={cell.key}
                      type="button"
                      aria-current={isSameCalendarDay(today, cell.date) ? "date" : undefined}
                      className={`calendar-cell day ${
                        isSameCalendarDay(selectedDate, cell.date) ? "selected" : ""
                      } ${isSameCalendarDay(today, cell.date) ? "today" : ""}`}
                      onClick={() => calendar.selectDate(cell.date)}
                    >
                      <span className="day-number">{cell.date.getDate()}</span>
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
              <p className="label">
                {`Тренировки на ${selectedDate.toLocaleDateString("ru-RU", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}`}
              </p>
              <div className="row filters-row">
                <select
                  value={filters.status}
                  onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
                >
                  <option value="all">Все упражнения</option>
                  <option value="completed">Только выполненные</option>
                  <option value="pending">Только невыполненные</option>
                </select>
                <select
                  value={filters.comment}
                  onChange={(e) => onFiltersChange({ ...filters, comment: e.target.value })}
                >
                  <option value="all">Все комментарии</option>
                  <option value="with_comment">Только с комментарием</option>
                  <option value="without_comment">Только без комментария</option>
                </select>
              </div>
              <ul className="list workout-task-list">
                {dayTodos.map((todo) => (
                  <CoachTodoCard
                    key={todo.id}
                    todo={todo}
                    date={selectedDate}
                    comment={comments[todo.id] ?? ""}
                    onCommentChange={(text) => onCommentChange(todo.id, text)}
                    onSaveComment={() => onSaveComment(todo.id, localIsoDate(selectedDate))}
                    onDelete={() => onDeleteTodo(todo.id)}
                    onOpenInstruction={() => onOpenInstruction(todo.id)}
                  />
                ))}
              </ul>
              {dayTodos.length === 0 ? <p className="muted">На этот день упражнений нет.</p> : null}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
