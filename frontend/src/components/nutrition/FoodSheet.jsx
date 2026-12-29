import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { INT_INPUT_PROPS, digitsOnly } from "../../utils/intInput";
import { Button, Field, Sheet, useUi } from "../ui";
import { MACROS, MEALS, decimalOnly, num, portion } from "./foodUtils";

/**
 * Добавление еды: поиск продукта → вес порции.
 * allowManual — запись без продукта (дневник клиента), entry — правка готовой записи.
 * onSubmit получает { mealType, foodId, portionSize, food } либо { mealType, name, calories, protein, fat, carbs }.
 */

const EMPTY = { name: "", calories: "", protein: "", fat: "", carbs: "" };
const toInput = (v) => (v ? String(v).replace(".", ",") : "");

function NutrientFields({ form, setForm, errors }) {
  return (
    <>
      <Field label="Калории, ккал" error={errors.calories}>
        <input {...INT_INPUT_PROPS} value={form.calories} onChange={(e) => setForm({ ...form, calories: digitsOnly(e.target.value) })} />
      </Field>
      <div className="nt-macros">
        {MACROS.map((m) => (
          <Field key={m.key} label={`${m.label}, г`}>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={form[m.key]}
              onChange={(e) => setForm({ ...form, [m.key]: decimalOnly(e.target.value) })}
            />
          </Field>
        ))}
      </div>
    </>
  );
}

export default function FoodSheet({ title, meal, entry, allowManual = false, onClose, onSubmit }) {
  const { confirm, toast } = useUi();
  const [mealType, setMealType] = useState(meal === "other" ? "" : meal);
  // search → portionSize; manual — своя запись; create — новый продукт
  const [step, setStep] = useState(entry ? (entry.portionSize ? "portionSize" : "manual") : "search");
  const [query, setQuery] = useState("");
  const [foods, setFoods] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [food, setFood] = useState(entry?.portionSize ? { ...entry, base: entry.portionSize } : null);
  const [portionSize, setPortionSize] = useState(entry?.portionSize ? String(entry.portionSize) : "100");
  const [form, setForm] = useState(
    entry && !entry.portionSize
      ? { name: entry.name, calories: String(entry.calories), ...Object.fromEntries(MACROS.map((m) => [m.key, toInput(entry[m.key])])) }
      : EMPTY
  );
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (step !== "search") return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const rows = await api.searchFoods(query.trim());
        if (cancelled) return;
        setFoods(rows);
        setLoadError("");
      } catch (err) {
        if (!cancelled) setLoadError(err.message);
      }
    }, foods ? 200 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, step, reload]);

  function go(next) {
    setErrors({});
    if (next === "create" || next === "manual") setForm({ ...EMPTY, name: query.trim() });
    setStep(next);
  }

  function checkForm() {
    const next = {};
    if (!form.name.trim()) next.name = "Введите название";
    if (form.calories === "") next.calories = "Укажите калории";
    setErrors(next);
    return !Object.keys(next).length;
  }

  async function run(fn) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event?.preventDefault();
    if (busy) return;
    if (step === "create") {
      if (checkForm()) {
        run(async () => {
          const created = await api.createFood({ ...form, name: form.name.trim(), calories: Number(form.calories) });
          setFood({ ...created, base: 100 });
          setErrors({});
          setStep("portionSize");
        });
      }
      return;
    }
    if (!mealType) {
      setErrors({ meal: "Выберите приём пищи" });
      return;
    }
    if (step === "manual") {
      if (checkForm()) run(() => onSubmit({ mealType, ...form, name: form.name.trim(), calories: Number(form.calories) }));
      return;
    }
    const weight = Number(portionSize);
    if (!weight || weight > 5000) {
      setErrors({ portionSize: "Вес порции: от 1 до 5000 г" });
      return;
    }
    run(() => onSubmit({ mealType, foodId: entry ? entry.foodId : food.id, portionSize: weight, food }));
  }

  async function removeFood(item) {
    const ok = await confirm({
      title: "Удалить продукт?",
      text: `«${item.name}» пропадёт из поиска. В меню и дневнике он останется.`,
      confirmLabel: "Удалить",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteFood(item.id);
      setReload((n) => n + 1);
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  const n = food ? portion(food, food.base, portionSize) : null;
  const heading = step === "create" ? "Новый продукт" : title;

  return (
    <Sheet
      open
      onClose={onClose}
      title={heading}
      footer={
        step === "search" ? null : (
          <div className="nt-sheet__footer">
            {!entry ? <Button onClick={() => go("search")}>К поиску</Button> : null}
            <Button variant="primary" loading={busy} onClick={submit}>
              {entry ? "Сохранить" : step === "create" ? "Создать" : "Добавить"}
            </Button>
          </div>
        )
      }
    >
      <form className="nt-sheet" onSubmit={submit}>
        {step !== "create" && step !== "search" ? (
          <div>
            <div className="uw-chips" role="group" aria-label="Приём пищи">
              {MEALS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`ui-raw uw-chip${mealType === m.id ? " is-on" : ""}`}
                  aria-pressed={mealType === m.id}
                  onClick={() => setMealType(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {errors.meal ? <p className="form-field__error" role="alert">{errors.meal}</p> : null}
          </div>
        ) : null}

        {step === "search" ? (
          <>
            <input type="search" value={query} placeholder="Найти продукт" aria-label="Найти продукт" onChange={(e) => setQuery(e.target.value)} />
            <div className="nt-sheet__links">
              <Button variant="text" size="sm" onClick={() => go("create")}>Новый продукт</Button>
              {allowManual ? <Button variant="text" size="sm" onClick={() => go("manual")}>Записать без продукта</Button> : null}
            </div>
            {loadError ? (
              <p className="form-field__error" role="alert">{loadError}</p>
            ) : !foods ? (
              <p className="muted">Загрузка…</p>
            ) : !foods.length ? (
              <p className="muted">Ничего не найдено</p>
            ) : (
              <ul className="nt-foods">
                {foods.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      className="ui-raw nt-food"
                      onClick={() => {
                        setFood({ ...f, base: 100 });
                        setErrors({});
                        setStep("portionSize");
                      }}
                    >
                      <span>{f.name}</span>
                      <span className="muted">{f.calories} ккал на 100 г</span>
                    </button>
                    {f.isMine ? (
                      <Button variant="icon" aria-label={`Удалить продукт ${f.name}`} onClick={() => removeFood(f)}>
                        <CrossIcon />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}

        {step === "portionSize" ? (
          <>
            <p className="nt-sheet__food">{food.name}</p>
            <Field label="Вес порции, г" error={errors.portionSize}>
              <input {...INT_INPUT_PROPS} value={portionSize} onFocus={(e) => e.target.select()} onChange={(e) => setPortionSize(digitsOnly(e.target.value))} />
            </Field>
            <p className="nt-sheet__result">
              <b>{n.calories} ккал</b>
              {MACROS.map((m) => (
                <span key={m.key} className="muted">
                  {m.label.toLowerCase()} {num(n[m.key])} г
                </span>
              ))}
            </p>
          </>
        ) : null}

        {step === "manual" || step === "create" ? (
          <>
            <Field label="Название" error={errors.name}>
              <input value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            {step === "create" ? <p className="muted nt-sheet__note">Значения на 100 г продукта</p> : null}
            <NutrientFields form={form} setForm={setForm} errors={errors} />
          </>
        ) : null}
        {errors.form ? <p className="form-field__error" role="alert">{errors.form}</p> : null}
        {/* Отправка по Enter: кнопка шторки лежит вне формы. */}
        {step !== "search" ? <input type="submit" hidden /> : null}
      </form>
    </Sheet>
  );
}

export function CrossIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
