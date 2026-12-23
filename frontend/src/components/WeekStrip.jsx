const DAY_LABELS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];

function startOfLocalDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Пн–вс текущей недели (локальный календарь). */
export function getCurrentWeekDates(anchor = new Date()) {
  const base = startOfLocalDay(anchor);
  const iso = ((base.getDay() + 6) % 7);
  const monday = new Date(base);
  monday.setDate(base.getDate() - iso);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

export default function WeekStrip({
  weekDates,
  selectedDate,
  isDayDone,
  isDayPlanned,
  onSelectDate,
  title = "Эта неделя",
  onGoToday,
}) {
  return (
    <section className="week-strip-card" aria-label={title || "Дни недели"}>
      {title ? <div className="week-strip-card__head">
        <h3 className="week-strip-card__title">{title}</h3>
        {onGoToday && selectedDate && startOfLocalDay(selectedDate).getTime() !== startOfLocalDay(new Date()).getTime() ? (
          <button type="button" className="week-strip-card__today" onClick={onGoToday}>
            Сегодня
          </button>
        ) : null}
      </div> : null}
      <div className="week-strip">
        {weekDates.map((date) => {
          const done = Boolean(isDayDone?.(date));
          const planned = !done && Boolean(isDayPlanned?.(date));
          const selected =
            selectedDate &&
            date.getFullYear() === selectedDate.getFullYear() &&
            date.getMonth() === selectedDate.getMonth() &&
            date.getDate() === selectedDate.getDate();
          const today = startOfLocalDay(new Date());
          const isToday =
            date.getFullYear() === today.getFullYear() &&
            date.getMonth() === today.getMonth() &&
            date.getDate() === today.getDate();
          return (
            <button
              key={date.toISOString()}
              type="button"
              className={[
                "week-strip__day",
                done ? "is-done" : "",
                planned ? "is-planned" : "",
                selected ? "is-selected" : "",
                isToday ? "is-today" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onSelectDate?.(date)}
              aria-pressed={selected}
              aria-label={`${DAY_LABELS[date.getDay()]}, ${date.getDate()}${done ? ", выполнено" : planned ? ", есть тренировка" : ""}`}
            >
              <span className="week-strip__label">{DAY_LABELS[date.getDay()]}</span>
              <span className="week-strip__dot" aria-hidden="true">
                {done ? "✓" : date.getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
