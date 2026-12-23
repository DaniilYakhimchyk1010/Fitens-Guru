import { countLabel } from "../../../components/marketplace/format";
import { Button, StatusBadge } from "../../../components/ui";
import { getCurrentWeekDates } from "../../../components/WeekStrip";
import { ageFromBirthDate, ruFullYearsLabel } from "../../../utils/ageLabels";
import { genderLabelRu } from "../../../utils/genderLabel";
import { formatMetricNum, formatShortDateRu } from "../../../utils/userFormat";
import { todoIsCompletedOnCalendarDate } from "../../../utils/workoutCalendar";
import { METRIC_FIELDS, latestMetricOf } from "../clientMetrics";

const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/** Сколько упражнений запланировано и выполнено за эти дни. */
function progressOn(dates, todosOn) {
  let total = 0;
  let done = 0;
  for (const date of dates) {
    for (const todo of todosOn(date)) {
      total += 1;
      if (todoIsCompletedOnCalendarDate(todo, date)) done += 1;
    }
  }
  return { total, done };
}

/** Обзор клиента на телефоне: частые действия, ход недели, замеры и анкета. */
export default function ClientOverview({ client, metrics, programs, calendar, onAssign, onOpenChat, onOpenTab }) {
  if (!client) return null;
  const today = progressOn([new Date()], calendar.todosOn);
  const week = progressOn(getCurrentWeekDates(), calendar.todosOn);
  const days = [...calendar.activeWeekdays].sort((a, b) => a - b);
  const daysLabel = days.length === 7 ? "Каждый день" : days.map((code) => DAYS[code - 1]).join(", ");
  const latest = METRIC_FIELDS.flatMap(([label, field, unit]) => {
    const value = latestMetricOf(metrics, field)?.[field];
    return value != null ? [{ label, value: formatMetricNum(value, unit) }] : [];
  });
  const age = ageFromBirthDate(client.birth_date);

  const facts = [
    ["Пол", client.gender ? genderLabelRu(client.gender) : null],
    ["Возраст", ruFullYearsLabel(age)],
    ["Дата рождения", client.birth_date ? formatShortDateRu(client.birth_date) : null],
    // Без замеров рост и вес берём из анкеты.
    ["Рост", !latest.length && client.height_cm != null ? formatMetricNum(client.height_cm, "см") : null],
    ["Вес", !latest.length && client.weight_kg != null ? formatMetricNum(client.weight_kg, "кг") : null],
    ["Программы", programs.length ? String(programs.length) : null],
    ["С вами с", client.assigned_at ? formatShortDateRu(client.assigned_at) : null],
    ["Почта", client.email],
  ].filter(([, value]) => value);

  return (
    <div className="cm-stack">
      {client.is_active === false ? <StatusBadge tone="warn">Неактивен</StatusBadge> : null}
      {client.training_goal ? (
        <p className="cm-goal">
          <span>Цель</span>
          {client.training_goal}
        </p>
      ) : null}

      <div className="cm-actions">
        {client.includes_training ? (
          <Button variant="primary" onClick={onAssign}>
            Добавить упражнение
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onOpenChat}>
          Написать
        </Button>
      </div>

      <section className="cm-card" aria-labelledby="cm-plan-title">
        <div className="cm-card__head">
          <h2 id="cm-plan-title">Тренировки</h2>
          <Button variant="text" onClick={() => onOpenTab("schedule")}>
            Открыть план
          </Button>
        </div>
        {week.total ? (
          <>
            <p className="cm-progress">
              <strong>
                {week.done} из {week.total}
              </strong>
              <span>упражнений за неделю</span>
            </p>
            <progress className="cm-bar" value={week.done} max={week.total} aria-label="Выполнено за неделю" />
          </>
        ) : null}
        <p className="cm-note">
          {today.total ? `Сегодня: ${today.done} из ${today.total}` : "Сегодня упражнений нет"}
        </p>
        <p className="cm-note">{days.length ? `Дни тренировок: ${daysLabel}` : "Дни тренировок не заданы"}</p>
      </section>

      <section className="cm-card" aria-labelledby="cm-metrics-title">
        <div className="cm-card__head">
          <h2 id="cm-metrics-title">Последние замеры</h2>
          {metrics.length ? (
            <Button variant="text" onClick={() => onOpenTab("metrics")}>
              Все
            </Button>
          ) : null}
        </div>
        {latest.length ? (
          <>
            <dl className="cm-values">
              {latest.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="cm-note">
              {countLabel(metrics.length, "замер", "замера", "замеров")}, последний {formatShortDateRu(metrics[0].metric_date)}
            </p>
          </>
        ) : (
          <p className="cm-note">Клиент ещё не добавил замеры.</p>
        )}
      </section>

      <section className="cm-card" aria-labelledby="cm-about-title">
        <div className="cm-card__head">
          <h2 id="cm-about-title">О клиенте</h2>
        </div>
        <dl className="cm-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
