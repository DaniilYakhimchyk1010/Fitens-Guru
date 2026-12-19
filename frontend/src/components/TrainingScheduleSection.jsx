import { useState } from "react";
import { useUi } from "./ui";

const WEEKDAYS = [
  { code: 1, short: "Пн", full: "понедельник" },
  { code: 2, short: "Вт", full: "вторник" },
  { code: 3, short: "Ср", full: "среду" },
  { code: 4, short: "Чт", full: "четверг" },
  { code: 5, short: "Пт", full: "пятницу" },
  { code: 6, short: "Сб", full: "субботу" },
  { code: 7, short: "Вс", full: "воскресенье" },
];

/**
 * Расписание тренировок клиента в профиле: в какие дни недели он тренируется.
 * Нажатие на день добавляет его сразу; убрать день — с подтверждением, тренер получит уведомление.
 */
export default function TrainingScheduleSection({ trainingDays = [], onAdd, onRemove }) {
  const { confirm, toast } = useUi();
  const [busyCode, setBusyCode] = useState(null);
  const byCode = new Map(trainingDays.map((d) => [Number(d.weekday_code), d]));

  async function toggle(day) {
    const existing = byCode.get(day.code);
    if (existing) {
      const ok = await confirm({
        title: `Убрать ${day.full} из расписания?`,
        text: "Тренер получит уведомление и сможет перенести упражнения на другие дни.",
        confirmLabel: "Убрать день",
        danger: true,
      });
      if (!ok) return;
    }
    setBusyCode(day.code);
    try {
      if (existing) await onRemove(existing.id);
      else await onAdd(day.code);
    } catch (err) {
      toast(err.message || "Не удалось изменить расписание. Попробуйте ещё раз");
    } finally {
      setBusyCode(null);
    }
  }

  const count = trainingDays.length;
  return (
    <section className="training-schedule" aria-labelledby="training-schedule-heading">
      <h3 id="training-schedule-heading" className="training-schedule__title">
        Расписание тренировок
      </h3>
      <p className="muted training-schedule__lead">
        {count
          ? `${count} ${count === 1 ? "день" : count < 5 ? "дня" : "дней"} в неделю`
          : "Отметьте дни, в которые тренируетесь."}
      </p>
      <div className="training-schedule__days" role="group" aria-label="Дни тренировок">
        {WEEKDAYS.map((day) => {
          const on = byCode.has(day.code);
          return (
            <button
              key={day.code}
              type="button"
              className={`ui-raw training-schedule__day${on ? " is-on" : ""}`}
              aria-pressed={on}
              aria-label={`${day.short}: ${on ? "день тренировки" : "отдых"}`}
              disabled={busyCode != null}
              onClick={() => toggle(day)}
            >
              {day.short}
            </button>
          );
        })}
      </div>
    </section>
  );
}
