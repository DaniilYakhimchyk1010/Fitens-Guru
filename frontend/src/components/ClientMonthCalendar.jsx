const WEEKDAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];

function sameDay(a, b) {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** «Декабрь 2026». */
export function monthTitle(date) {
  const month = date.toLocaleDateString("ru-RU", { month: "long" });
  return `${month[0].toUpperCase()}${month.slice(1)} ${date.getFullYear()}`;
}

export default function ClientMonthCalendar({
  cursor,
  selectedDate,
  cells = [],
  onPrevMonth,
  onNextMonth,
  onSelectDate,
  onGoToday,
}) {
  const title = cursor
    ? monthTitle(cursor)
    : "";
  const today = new Date();

  return (
    <section className="mx-cal" aria-label="Календарь тренировок">
      <div className="mx-cal__toolbar">
        <button type="button" className="mx-cal__nav" onClick={onPrevMonth} aria-label="Предыдущий месяц">
          ‹
        </button>
        <div className="mx-cal__title-wrap">
          <h3 className="mx-cal__title">{title}</h3>
          <button type="button" className="mx-cal__today" onClick={onGoToday}>
            Сегодня
          </button>
        </div>
        <button type="button" className="mx-cal__nav" onClick={onNextMonth} aria-label="Следующий месяц">
          ›
        </button>
      </div>

      <div className="mx-cal__weekdays" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className="mx-cal__grid" role="grid" aria-label={title}>
        {cells.map((cell) => {
          if (!cell?.date) {
            return <div key={cell.key} className="mx-cal__cell is-empty" />;
          }
          const selected = sameDay(cell.date, selectedDate);
          const isToday = sameDay(cell.date, today);
          const hasTodos = Number(cell.todosCount) > 0;
          const allDone =
            hasTodos && Number(cell.completedCount) >= Number(cell.todosCount);
          const partial =
            hasTodos &&
            Number(cell.completedCount) > 0 &&
            Number(cell.completedCount) < Number(cell.todosCount);

          return (
            <button
              key={cell.key}
              type="button"
              role="gridcell"
              className={[
                "mx-cal__cell",
                selected ? "is-selected" : "",
                isToday ? "is-today" : "",
                allDone ? "is-done" : "",
                partial ? "is-partial" : "",
                hasTodos ? "has-workout" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelectDate?.(cell.date)}
              aria-pressed={selected}
              aria-label={`${cell.date.getDate()}, ${
                hasTodos
                  ? `${cell.completedCount} из ${cell.todosCount}`
                  : "нет тренировки"
              }`}
            >
              <span className="mx-cal__day">{cell.date.getDate()}</span>
              {hasTodos ? (
                <span className="mx-cal__dots" aria-hidden="true">
                  <i className={allDone ? "is-done" : partial ? "is-partial" : ""} />
                </span>
              ) : (
                <span className="mx-cal__dots mx-cal__dots--empty" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
