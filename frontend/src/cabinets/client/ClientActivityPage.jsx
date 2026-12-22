import ClientMonthCalendar from "../../components/ClientMonthCalendar";
import { CheckIcon } from "../../components/ClientWorkoutHub";
import { dayTitle } from "../../utils/dateLabel";
import { agendaLoad, isSameCalendarDay, todoIsCompletedOnCalendarDate } from "../../utils/workoutCalendar";

/** «Активность»: календарь месяца и план на выбранный день. */
export default function ClientActivityPage({ calendar, nextWorkoutTitle, onOpenWorkout }) {
  const { selectedDate, selectedTodos } = calendar;
  return (
    <div className="client-calendar-page fx-activity" id="app-section-client-calendar">
      <ClientMonthCalendar
        cursor={calendar.cursor}
        selectedDate={selectedDate}
        cells={calendar.monthCells}
        onPrevMonth={() => calendar.goToMonth(-1)}
        onNextMonth={() => calendar.goToMonth(1)}
        onSelectDate={(date) => {
          if (isSameCalendarDay(date, selectedDate)) {
            onOpenWorkout();
            return;
          }
          calendar.selectDate(date);
        }}
        onGoToday={calendar.goToToday}
      />
      <section className="client-calendar-agenda" aria-label="План на день">
        <div className="client-calendar-agenda__head">
          <h3>{dayTitle(selectedDate)}</h3>
          {selectedTodos.length > 0 ? (
            <button
              type="button"
              className="link-btn client-calendar-agenda__cta"
              onClick={onOpenWorkout}
            >
              К тренировке
            </button>
          ) : null}
        </div>
        {selectedTodos.length === 0 ? (
          <p className="muted fx-empty">
            Тренировки в этот день нет.{nextWorkoutTitle ? ` Следующая: ${nextWorkoutTitle}.` : ""}
          </p>
        ) : (
          <ul className="fx-agenda-list">
            {selectedTodos.map((todo) => {
              const done = todoIsCompletedOnCalendarDate(
                todo,
                selectedDate
              );
              return (
                <li key={todo.id} className={done ? "is-done" : undefined}>
                  <span>{todo.exercise_name || todo.title}</span>
                  <small className="muted">{agendaLoad(todo, selectedDate, done)}</small>
                  {done ? <CheckIcon /> : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
