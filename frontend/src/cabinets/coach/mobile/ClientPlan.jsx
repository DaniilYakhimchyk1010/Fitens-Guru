import { useState } from "react";
import ClientMonthCalendar from "../../../components/ClientMonthCalendar";
import { Button, EmptyState, Sheet } from "../../../components/ui";
import WeekStrip from "../../../components/WeekStrip";
import { isSameCalendarDay, localIsoDate, todoIsCompletedOnCalendarDate, withDayResult } from "../../../utils/workoutCalendar";
import PlanTask from "./PlanTask";

const dayMonth = (date) => date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

function weekTitle([first, , , , , , last]) {
  return first.getMonth() === last.getMonth()
    ? `${first.getDate()}–${dayMonth(last)}`
    : `${first.toLocaleDateString("ru-RU", { day: "numeric", month: "short" })} – ${last.toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}`;
}

function dayTitle(date) {
  const text = date.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  return text[0].toUpperCase() + text.slice(1);
}

/** План клиента на телефоне: неделя, упражнения выбранного дня; месяц открывается в шторке. */
export default function ClientPlan({ calendar, canAssign, comments, onAssign, onCommentChange, onSaveComment, onDeleteTodo, onOpenInstruction }) {
  const { selectedDate, weekDates } = calendar;
  const [monthOpen, setMonthOpen] = useState(false);
  const todos = calendar.selectedTodos;
  const done = todos.filter((todo) => todoIsCompletedOnCalendarDate(todo, selectedDate)).length;

  function shiftWeek(offset) {
    calendar.selectDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + offset * 7));
  }

  function openMonth() {
    // Шторка открывается на месяце выбранного дня.
    const { cursor } = calendar;
    calendar.goToMonth((selectedDate.getFullYear() - cursor.getFullYear()) * 12 + selectedDate.getMonth() - cursor.getMonth());
    setMonthOpen(true);
  }

  return (
    <div className="cm-stack">
      <section className="cm-week" aria-label="Неделя">
        <div className="cm-week__head">
          <Button variant="icon" aria-label="Предыдущая неделя" onClick={() => shiftWeek(-1)}>
            ‹
          </Button>
          <strong aria-live="polite">{weekTitle(weekDates)}</strong>
          <Button variant="icon" aria-label="Следующая неделя" onClick={() => shiftWeek(1)}>
            ›
          </Button>
          <span className="cm-week__links">
            {isSameCalendarDay(selectedDate, new Date()) ? null : (
              <Button variant="text" onClick={calendar.goToToday}>
                Сегодня
              </Button>
            )}
            <Button variant="text" onClick={openMonth}>
              Месяц
            </Button>
          </span>
        </div>
        <WeekStrip
          title=""
          weekDates={weekDates}
          selectedDate={selectedDate}
          isDayDone={calendar.dayIsDone}
          isDayPlanned={calendar.dayHasWorkout}
          onSelectDate={calendar.selectDate}
        />
      </section>

      <section className="cm-day" aria-labelledby="cm-day-title">
        <div className="cm-day__head">
          <h2 id="cm-day-title">{dayTitle(selectedDate)}</h2>
          {todos.length ? (
            <span className="cm-note">
              Выполнено {done} из {todos.length}
            </span>
          ) : null}
        </div>
        {todos.length ? (
          <ul className="cm-list">
            {todos.map((todo) => (
              <PlanTask
                key={todo.id}
                todo={withDayResult(todo, selectedDate)}
                date={selectedDate}
                comment={comments[todo.id] ?? ""}
                onCommentChange={(text) => onCommentChange(todo.id, text)}
                onSaveComment={() => onSaveComment(todo.id, localIsoDate(selectedDate))}
                onDelete={() => onDeleteTodo(todo.id)}
                onOpenInstruction={() => onOpenInstruction(todo.id)}
              />
            ))}
          </ul>
        ) : (
          <EmptyState title="На этот день упражнений нет" />
        )}
        {canAssign ? (
          <Button variant="primary" block onClick={onAssign}>
            Добавить упражнение
          </Button>
        ) : (
          <p className="cm-note">В тариф клиента не входят тренировки, план он составляет сам.</p>
        )}
      </section>

      <Sheet open={monthOpen} onClose={() => setMonthOpen(false)} title="Выберите день">
        <ClientMonthCalendar
          cursor={calendar.cursor}
          selectedDate={selectedDate}
          cells={calendar.monthCells}
          onPrevMonth={() => calendar.goToMonth(-1)}
          onNextMonth={() => calendar.goToMonth(1)}
          onGoToday={() => {
            calendar.goToToday();
            setMonthOpen(false);
          }}
          onSelectDate={(date) => {
            calendar.selectDate(date);
            setMonthOpen(false);
          }}
        />
      </Sheet>
    </div>
  );
}
