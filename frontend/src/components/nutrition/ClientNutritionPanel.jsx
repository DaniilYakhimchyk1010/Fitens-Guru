import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { INT_INPUT_PROPS, digitsOnly } from "../../utils/intInput";
import { Button, EmptyState, Field, Sheet, SkeletonList, useUi } from "../ui";
import FoodSheet, { CrossIcon } from "./FoodSheet";
import GoalProgress from "./GoalProgress";
import { MACROS, MEALS, WEEKDAYS, dayTitle, num, portion, shiftYmd, toYmd, total } from "./foodUtils";

/** Питание клиента глазами тренера: нормы и меню на неделю, дневник за неделю. */

// Несохранённое меню переживает переход на другую вкладку.
const drafts = new Map();
let nextKey = 1;

const TARGETS = [{ key: "calories", label: "Калории, ккал", max: 5 }, ...MACROS.map((m) => ({ key: m.key, label: `${m.label}, г`, max: 4 }))];

function toDraft(plan) {
  return {
    target: Object.fromEntries(TARGETS.map((t) => [t.key, plan.target[t.key] != null ? String(plan.target[t.key]) : ""])),
    comment: plan.comment,
    items: plan.items.map((i) => ({ ...i, key: nextKey++, base: { ...i }, portionSize: String(i.portionSize) })),
  };
}
const nutrients = (item) => portion(item.base, item.base.portionSize, item.portionSize);
const validPortion = (g) => Number(g) >= 1 && Number(g) <= 5000;

function CopyDaySheet({ from, filled, onClose, onCopy }) {
  const [days, setDays] = useState([]);
  const overwritten = days.filter((d) => filled.has(d));
  return (
    <Sheet
      open
      onClose={onClose}
      title="Скопировать меню"
      footer={
        <Button variant="primary" block disabled={!days.length} onClick={() => onCopy(days)}>
          Скопировать
        </Button>
      }
    >
      <div className="uw-sheet">
        <p className="uw-sheet__text">{WEEKDAYS[from - 1].label}: на какие дни перенести</p>
        <div className="uw-days" role="group" aria-label="Дни">
          {WEEKDAYS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`ui-raw uw-day${days.includes(d.id) ? " is-on" : ""}`}
              aria-label={d.label}
              aria-pressed={days.includes(d.id)}
              disabled={d.id === from}
              onClick={() => setDays(days.includes(d.id) ? days.filter((x) => x !== d.id) : [...days, d.id])}
            >
              {d.short}
            </button>
          ))}
        </div>
        {overwritten.length ? (
          <p className="muted uw-sheet__text">
            Меню этих дней заменится: {overwritten.sort().map((d) => WEEKDAYS[d - 1].label.toLowerCase()).join(", ")}.
          </p>
        ) : null}
      </div>
    </Sheet>
  );
}

function PlanEditor({ clientId }) {
  const { confirm, toast } = useUi();
  const [draft, setDraftState] = useState(() => drafts.get(clientId) || null);
  const [dirty, setDirty] = useState(() => drafts.has(clientId));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [weekday, setWeekday] = useState(() => ((new Date().getDay() + 6) % 7) + 1);
  const [addMeal, setAddMeal] = useState(null);
  const [copying, setCopying] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const plan = await api.getClientNutritionPlan(clientId);
      drafts.delete(clientId);
      setDraftState(toDraft(plan));
      setDirty(false);
    } catch (err) {
      setError(err.message);
    }
  }, [clientId]);
  useEffect(() => {
    if (!drafts.has(clientId)) load();
  }, [clientId, load]);

  function change(patch) {
    const next = { ...draft, ...patch };
    drafts.set(clientId, next);
    setDraftState(next);
    setDirty(true);
  }

  async function save() {
    const bad = draft.items.find((i) => !validPortion(i.portionSize));
    if (bad) {
      setWeekday(bad.weekday);
      toast(`${bad.name}: укажите вес от 1 до 5000 г`, { tone: "error" });
      return;
    }
    setSaving(true);
    try {
      const plan = await api.saveClientNutritionPlan(clientId, {
        target: Object.fromEntries(TARGETS.map((t) => [t.key, draft.target[t.key] === "" ? null : Number(draft.target[t.key])])),
        comment: draft.comment,
        items: draft.items.map((i) => ({ id: i.id, copyOf: i.copyOf, foodId: i.foodId, weekday: i.weekday, meal: i.meal, portionSize: Number(i.portionSize) })),
      });
      drafts.delete(clientId);
      setDraftState(toDraft(plan));
      setDirty(false);
      toast("План питания сохранён");
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function discard() {
    if (await confirm({ title: "Отменить изменения?", text: "Вернётся последнее сохранённое меню.", confirmLabel: "Отменить изменения", danger: true })) load();
  }

  function copyTo(days) {
    const source = draft.items.filter((i) => i.weekday === weekday);
    const rest = draft.items.filter((i) => !days.includes(i.weekday));
    const copies = days.flatMap((d) => source.map((i) => ({ ...i, id: undefined, copyOf: i.id ?? i.copyOf, key: nextKey++, weekday: d })));
    change({ items: [...rest, ...copies] });
    setCopying(false);
  }

  if (error && !draft) return <EmptyState title="План недоступен" text={error} action={<Button onClick={load}>Повторить</Button>} />;
  if (!draft) return <SkeletonList rows={4} avatar={false} />;

  const dayItems = draft.items.filter((i) => i.weekday === weekday);
  const filled = new Set(draft.items.map((i) => i.weekday));
  const target = Object.fromEntries(TARGETS.map((t) => [t.key, Number(draft.target[t.key]) || null]));

  return (
    <div className="nt-hub">
      <section className="nt-block" aria-label="Норма на день">
        <h3>Норма на день</h3>
        <div className="nt-targets">
          {TARGETS.map((t) => (
            <Field key={t.key} label={t.label}>
              <input
                {...INT_INPUT_PROPS}
                value={draft.target[t.key]}
                onChange={(e) => change({ target: { ...draft.target, [t.key]: digitsOnly(e.target.value, t.max) } })}
              />
            </Field>
          ))}
        </div>
        <Field label="Комментарий" value={draft.comment} maxLength={1000}>
          <textarea rows={2} value={draft.comment} onChange={(e) => change({ comment: e.target.value })} />
        </Field>
      </section>

      <section className="nt-block" aria-label="Меню">
        <div className="nt-block__head">
          <h3>Меню</h3>
          <Button variant="text" size="sm" disabled={!dayItems.length} onClick={() => setCopying(true)}>
            Скопировать день
          </Button>
        </div>
        <div className="uw-days" role="group" aria-label="День недели">
          {WEEKDAYS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`ui-raw uw-day${d.id === weekday ? " is-on" : ""}${filled.has(d.id) ? " nt-day--filled" : ""}`}
              aria-label={`${d.label}${filled.has(d.id) ? "" : ", меню пустое"}`}
              aria-pressed={d.id === weekday}
              onClick={() => setWeekday(d.id)}
            >
              {d.short}
            </button>
          ))}
        </div>
        <GoalProgress totals={total(dayItems.map(nutrients))} target={target} />
        <div className="nt-meals">
          {MEALS.map((meal) => {
            const items = dayItems.filter((i) => i.meal === meal.id);
            return (
              <section key={meal.id} className="nt-meal" aria-label={meal.label}>
                <header className="nt-meal__head">
                  <h4>{meal.label}</h4>
                  {items.length ? <span className="muted">{num(total(items.map(nutrients)).calories)} ккал</span> : null}
                </header>
                {items.length ? (
                  <ul className="nt-items">
                    {items.map((i) => (
                      <li key={i.key} className="nt-edit">
                        <span className="nt-edit__name">
                          <span className="nt-item__name">{i.name}</span>
                          <span className="nt-item__meta muted">{nutrients(i).calories} ккал</span>
                        </span>
                        <label className="nt-edit__grams">
                          <input
                            {...INT_INPUT_PROPS}
                            value={i.portionSize}
                            aria-label={`Вес, г: ${i.name}`}
                            aria-invalid={validPortion(i.portionSize) ? undefined : "true"}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              change({ items: draft.items.map((x) => (x.key === i.key ? { ...x, portionSize: digitsOnly(e.target.value) } : x)) })
                            }
                          />
                          <span className="muted">г</span>
                        </label>
                        <Button variant="icon" aria-label={`Убрать: ${i.name}`} onClick={() => change({ items: draft.items.filter((x) => x.key !== i.key) })}>
                          <CrossIcon />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="nt-meal__actions">
                  <Button variant="text" size="sm" onClick={() => setAddMeal(meal.id)}>Добавить продукт</Button>
                </div>
              </section>
            );
          })}
        </div>
      </section>

      {dirty ? (
        <div className="nt-save">
          <Button onClick={discard} disabled={saving}>Отменить</Button>
          <Button variant="primary" loading={saving} onClick={save}>Сохранить план</Button>
        </div>
      ) : null}

      {addMeal ? (
        <FoodSheet
          title="Добавить продукт"
          meal={addMeal}
          onClose={() => setAddMeal(null)}
          onSubmit={({ mealType, portionSize, food }) => {
            change({
              items: [
                ...draft.items,
                { key: nextKey++, weekday, meal: mealType, foodId: food.id, name: food.name, portionSize: String(portionSize), base: { ...food, portionSize: 100 } },
              ],
            });
            setAddMeal(null);
          }}
        />
      ) : null}
      {copying ? <CopyDaySheet from={weekday} filled={filled} onClose={() => setCopying(false)} onCopy={copyTo} /> : null}
    </div>
  );
}

function ClientDiary({ clientId }) {
  const today = toYmd(new Date());
  const [to, setTo] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      setData(null);
      setData(await api.getClientFoodDiary(clientId, to));
    } catch (err) {
      setError(err.message);
    }
  }, [clientId, to]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <EmptyState title="Дневник недоступен" text={error} action={<Button onClick={load}>Повторить</Button>} />;
  const mealLabel = (id) => MEALS.find((m) => m.id === id)?.label || "Без приёма пищи";

  return (
    <div className="nt-hub">
      {!data ? (
        <SkeletonList rows={5} avatar={false} />
      ) : (
        <ul className="nt-diary">
          {data.days.map((d) => {
            const eaten = d.planned.filter((i) => i.eaten).length;
            const rows = [...d.planned.map((i) => ({ ...i, mealType: i.meal, planned: true })), ...d.entries];
            const empty = !eaten && !d.entries.length;
            return (
              <li key={d.date}>
                <details>
                  <summary>
                    <b>{dayTitle(d.date)}</b>
                    <span className="muted">
                      {empty ? "Нет записей" : `${num(d.totals.calories)}${data.target?.calories ? ` из ${num(data.target.calories)}` : ""} ккал`}
                      {d.planned.length ? `, по меню ${eaten} из ${d.planned.length}` : ""}
                    </span>
                  </summary>
                  {rows.length ? (
                    <div className="nt-diary__body">
                      <GoalProgress totals={d.totals} target={data.target} />
                      {[...MEALS.map((m) => m.id), "other"].map((id) => {
                        const list = rows.filter((r) => r.mealType === id);
                        if (!list.length) return null;
                        return (
                          <div key={id}>
                            <h4>{mealLabel(id)}</h4>
                            <ul className="nt-items">
                              {list.map((r) => (
                                <li key={`${r.planned ? "p" : "e"}${r.id}`} className={`nt-log${r.planned && !r.eaten ? " is-missed" : ""}`}>
                                  <span className="nt-item__name">{r.name}</span>
                                  <span className="nt-item__meta muted">
                                    {r.portionSize ? `${r.portionSize} г, ` : ""}{r.calories} ккал
                                    {r.planned ? (r.eaten ? "" : ", не отмечено") : ", добавлено клиентом"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </details>
              </li>
            );
          })}
        </ul>
      )}
      <div className="nt-weeks">
        <Button size="sm" onClick={() => setTo(shiftYmd(to, -7))}>Неделей раньше</Button>
        {to < today ? <Button size="sm" onClick={() => setTo(shiftYmd(to, 7))}>Неделей позже</Button> : null}
      </div>
    </div>
  );
}

export default function ClientNutritionPanel({ clientId }) {
  const [view, setView] = useState("plan");
  return (
    <div>
      <div className="uw-tabs nt-tabs" role="group" aria-label="Питание клиента">
        {[["plan", "Меню"], ["diary", "Дневник"]].map(([id, label]) => (
          <button key={id} type="button" className={`ui-raw uw-tabs__item${view === id ? " is-on" : ""}`} aria-pressed={view === id} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </div>
      {view === "plan" ? <PlanEditor clientId={clientId} /> : <ClientDiary clientId={clientId} />}
    </div>
  );
}
