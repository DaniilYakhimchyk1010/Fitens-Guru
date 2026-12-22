import { useMemo, useState } from "react";
import { getCurrentWeekDates } from "../components/WeekStrip";
import { todoIsCompletedOnCalendarDate, todoShowsOnWorkoutCalendar } from "../utils/workoutCalendar";

/** Выбранный день, неделя и месяц календаря и задания на них. Общий для клиента и тренера. */
export function useWorkoutCalendar(todos, trainingDays) {
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const activeWeekdays = useMemo(
    () => new Set(trainingDays.map((day) => Number(day.weekday_code)).filter((code) => code >= 1 && code <= 7)),
    [trainingDays]
  );

  const todosOn = (date) => todos.filter((todo) => todoShowsOnWorkoutCalendar(todo, date, activeWeekdays, false));
  const dayHasWorkout = (date) => todosOn(date).length > 0;
  const dayIsDone = (date) => {
    const dayTodos = todosOn(date);
    return dayTodos.length > 0 && dayTodos.every((todo) => todoIsCompletedOnCalendarDate(todo, date));
  };

  /** Клетки месяца с понедельника; у пустых по краям date = null. */
  const monthCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const cells = Array.from({ length: offset }, (_, i) => ({ key: `empty-start-${i}`, date: null }));
    for (let day = 1; day <= daysInMonth; day += 1) {
      const date = new Date(year, month, day);
      const dayTodos = todosOn(date);
      cells.push({
        key: `day-${day}`,
        date,
        todosCount: dayTodos.length,
        completedCount: dayTodos.filter((todo) => todoIsCompletedOnCalendarDate(todo, date)).length,
      });
    }
    while (cells.length % 7 !== 0) cells.push({ key: `empty-end-${cells.length}`, date: null });
    return cells;
  }, [cursor, todos, activeWeekdays]);

  function goToMonth(offset) {
    setCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + offset, 1));
  }

  function goToToday() {
    const now = new Date();
    setSelectedDate(now);
    setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
  }

  return {
    cursor,
    selectedDate,
    selectDate: setSelectedDate,
    goToMonth,
    goToToday,
    monthCells,
    weekDates: getCurrentWeekDates(selectedDate),
    activeWeekdays,
    selectedTodos: todosOn(selectedDate),
    todosOn,
    dayHasWorkout,
    dayIsDone,
  };
}
