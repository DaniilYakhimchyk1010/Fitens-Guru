import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api/client";
import { Button, EmptyState, SkeletonList, useUi } from "../ui";
import FoodSheet, { CrossIcon } from "./FoodSheet";
import GoalProgress from "./GoalProgress";
import { MEALS, dayTitle, num, shiftYmd, toYmd, total } from "./foodUtils";

/** Питание клиента: нормы и меню тренера на день, отметки «съедено» и свои записи. */

function Chevron({ left }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={left ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

export default function NutritionHub() {
  const { confirm, toast } = useUi();
  const [date, setDate] = useState(() => toYmd(new Date()));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(null); // { meal } | { entry }
  const [pending, setPending] = useState(() => new Set());
  const dateRef = useRef(date);
  dateRef.current = date;
  const isFuture = date > toYmd(new Date());

  // Ответ за день, с которого уже ушли, не показываем.
  const show = useCallback((day) => {
    if (day.date === dateRef.current) setData(day);
  }, []);
  const load = useCallback(async () => {
    try {
      setError("");
      show(await api.getNutritionDay(date));
    } catch (err) {
      setError(err.message);
    }
  }, [date, show]);
  useEffect(() => {
    load();
  }, [load]);

  async function setEaten(items, eaten) {
    const ids = items.map((i) => i.id);
    setPending((p) => new Set([...p, ...ids]));
    try {
      show(await api.setPlanEaten({ date, itemIds: ids, eaten }));
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setPending((p) => new Set([...p].filter((id) => !ids.includes(id))));
    }
  }

  async function save({ food: _food, ...payload }) {
    if (sheet.entry) await api.updateFoodEntry(sheet.entry.id, payload);
    else await api.createFoodEntry({ ...payload, date });
    setSheet(null);
    await load();
  }

  async function remove(entry) {
    const ok = await confirm({ title: "Удалить запись?", text: entry.name, confirmLabel: "Удалить", danger: true });
    if (!ok) return;
    try {
      await api.deleteFoodEntry(entry.id);
      await load();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  const day = data?.date === date ? data : null;
  const meals = day?.entries.some((e) => e.mealType === "other") ? [...MEALS, { id: "other", label: "Без приёма пищи" }] : MEALS;

  return (
    <div className="nt-hub">
      <div className="nt-date">
        <Button variant="icon" aria-label="Предыдущий день" onClick={() => setDate(shiftYmd(date, -1))}>
          <Chevron left />
        </Button>
        <label className="nt-date__label">
          <span aria-live="polite">{dayTitle(date)}</span>
          <input
            type="date"
            value={date}
            aria-label="Выбрать дату"
            onClick={(e) => e.currentTarget.showPicker?.()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
        <Button variant="icon" aria-label="Следующий день" onClick={() => setDate(shiftYmd(date, 1))}>
          <Chevron />
        </Button>
      </div>

      {error && !day ? (
        <EmptyState title="Не удалось загрузить питание" text={error} action={<Button onClick={load}>Повторить</Button>} />
      ) : !day ? (
        <SkeletonList rows={4} avatar={false} />
      ) : (
        <>
          <GoalProgress totals={isFuture ? day.plannedTotals : day.totals} target={day.target} />
          {!day.hasPlan ? <p className="muted nt-note">Тренер ещё не составил меню.</p> : null}
          {day.comment ? (
            <div className="nt-comment">
              <b>Комментарий тренера</b>
              <p>{day.comment}</p>
            </div>
          ) : null}
          <div className="nt-meals">
            {meals.map((meal) => {
              const planned = day.planned.filter((i) => i.meal === meal.id);
              const entries = day.entries.filter((e) => e.mealType === meal.id);
              const left = planned.filter((i) => !i.eaten);
              const eatenKcal = total([...planned.filter((i) => i.eaten), ...entries]).calories;
              const kcal = isFuture ? total(planned).calories : eatenKcal;
              return (
                <section key={meal.id} className="nt-meal" aria-label={meal.label}>
                  <header className="nt-meal__head">
                    <h3>{meal.label}</h3>
                    {kcal ? <span className="muted">{num(kcal)} ккал</span> : null}
                  </header>
                  {planned.length || entries.length ? (
                    <ul className="nt-items">
                      {planned.map((i) => (
                        <li key={`p${i.id}`}>
                          <label className={`nt-check${i.eaten ? " is-on" : ""}`}>
                            <input
                              type="checkbox"
                              checked={i.eaten}
                              disabled={isFuture || pending.has(i.id)}
                              onChange={() => setEaten([i], !i.eaten)}
                            />
                            <span className="nt-item__name">{i.name}</span>
                            <span className="nt-item__meta muted">{i.portionSize} г, {i.calories} ккал</span>
                          </label>
                        </li>
                      ))}
                      {entries.map((e) => (
                        <li key={e.id} className="nt-own">
                          <button type="button" className="ui-raw nt-own__main" aria-label={`Изменить: ${e.name}`} onClick={() => setSheet({ entry: e })}>
                            <span className="nt-item__name">{e.name}</span>
                            <span className="nt-item__meta muted">{e.portionSize ? `${e.portionSize} г, ` : ""}{e.calories} ккал</span>
                          </button>
                          <Button variant="icon" aria-label={`Удалить: ${e.name}`} onClick={() => remove(e)}>
                            <CrossIcon />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {!isFuture && meal.id !== "other" ? (
                    <div className="nt-meal__actions">
                      <Button variant="text" size="sm" onClick={() => setSheet({ meal: meal.id })}>Добавить еду</Button>
                      {left.length > 1 ? (
                        <Button variant="text" size="sm" disabled={left.some((i) => pending.has(i.id))} onClick={() => setEaten(left, true)}>
                          Отметить всё
                        </Button>
                      ) : null}
                    </div>
                  ) : isFuture && !planned.length ? (
                    <p className="muted nt-note">Нет в меню</p>
                  ) : null}
                </section>
              );
            })}
          </div>
        </>
      )}

      {sheet ? (
        <FoodSheet
          title={sheet.entry ? "Изменить запись" : "Добавить еду"}
          meal={sheet.entry?.mealType || sheet.meal}
          entry={sheet.entry}
          allowManual
          onClose={() => setSheet(null)}
          onSubmit={save}
        />
      ) : null}
    </div>
  );
}
