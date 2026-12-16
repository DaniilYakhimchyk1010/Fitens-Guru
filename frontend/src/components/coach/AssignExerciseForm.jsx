import { useEffect, useMemo, useState } from "react";
import { Button, EmptyState, useUi } from "../ui";
import Stepper from "../workouts/Stepper";
import { ExerciseThumb } from "../workouts/WorkoutBuilder";
import { WEEKDAYS, isCardio, itemLoad } from "../workouts/workoutFormat";
import { MUSCLE_GROUPS, muscleGroupLabel } from "../../constants/muscleGroups";
import { exerciseAllowsExternalWeight } from "../../constants/loadTypes";

const shortDays = (codes) =>
  WEEKDAYS.filter((d) => codes.includes(d.value)).map((d) => d.short).join(", ");

const fromExercise = (e) => {
  const item = {
    exerciseId: Number(e.id),
    name: e.name,
    muscleGroup: e.muscle_group || "other",
    loadType: e.load_type,
    imageUrl: e.media_image_url,
    allowsWeight: exerciseAllowsExternalWeight(e),
  };
  return isCardio(item)
    ? { ...item, sets: "1", reps: "20", weightKg: "" }
    : { ...item, sets: "3", reps: "10", weightKg: "" };
};

const customExercise = (name) => ({
  exerciseId: null,
  name,
  allowsWeight: true,
  sets: "3",
  reps: "10",
  weightKg: "",
});

/**
 * Тренер добавляет упражнение в план клиента: упражнение → дни → нагрузка.
 * activeDays — дни из графика клиента; defaultDay — день, выбранный в календаре.
 * onAssign добавляет упражнение и возвращает { failedDays, error }.
 */
export default function AssignExerciseForm({ exercises = [], activeDays, defaultDay, onAssign }) {
  const { toast } = useUi();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [item, setItem] = useState(null);
  const [days, setDays] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (defaultDay) setDays([defaultDay]);
  }, [defaultDay]);

  const chosenDays = days.filter((d) => activeDays.has(d));

  const groups = useMemo(() => {
    const present = new Set(exercises.map((e) => e.muscle_group || "other"));
    return MUSCLE_GROUPS.filter((g) => present.has(g.value));
  }, [exercises]);

  const search = query.trim();
  const list = useMemo(() => {
    const q = search.toLowerCase();
    return exercises
      .filter((e) => !group || (e.muscle_group || "other") === group)
      .filter((e) => !q || String(e.name || "").toLowerCase().includes(q))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  }, [exercises, search, group]);
  const hasExactMatch = exercises.some(
    (e) => String(e.name || "").trim().toLowerCase() === search.toLowerCase()
  );

  function choose(next) {
    setItem(next);
    setErrors((e) => ({ ...e, item: undefined }));
  }

  function toggleDay(day) {
    setDays(chosenDays.includes(day) ? chosenDays.filter((d) => d !== day) : [...chosenDays, day]);
    setErrors((e) => ({ ...e, days: undefined }));
  }

  async function submit(e) {
    e.preventDefault();
    if (saving) return;
    const next = {};
    if (!item) next.item = "Выберите упражнение";
    if (!chosenDays.length) next.days = "Выберите хотя бы один день";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const { failedDays, error } = await onAssign({
        exerciseId: item.exerciseId,
        title: item.name,
        plannedSets: Number(item.sets) || 1,
        plannedReps: Number(item.reps) || 1,
        plannedWeightKg: item.allowsWeight && Number(item.weightKg) > 0 ? Number(item.weightKg) : null,
        weekdays: [...chosenDays].sort((a, b) => a - b),
      });
      if (failedDays.length) {
        // Остаются только недобавленные дни: повторное нажатие не создаст дубликаты.
        setDays(failedDays);
        toast(`Не добавлено на ${shortDays(failedDays)}: ${error}`, { tone: "error" });
        return;
      }
      toast(`${item.name} — в плане на ${shortDays(chosenDays)}`);
      setItem(null);
      setQuery("");
    } finally {
      setSaving(false);
    }
  }

  if (!activeDays.size) {
    return (
      <EmptyState
        title="Клиент ещё не выбрал дни тренировок"
        text="Упражнения назначаются на дни из графика клиента. Попросите клиента отметить их в своём профиле."
      />
    );
  }

  const cardio = item ? isCardio(item) : false;
  const patch = (change) => setItem((prev) => ({ ...prev, ...change }));

  return (
    <form className="assign-form" onSubmit={submit} noValidate>
      <h3 className="assign-form__title">Добавить упражнение клиенту</h3>

      <section className="assign-form__step" aria-label="Упражнение">
        <span className="assign-form__label">Упражнение</span>
        {item ? (
          <div className="assign-form__chosen">
            <ExerciseThumb src={item.imageUrl} name={item.name} />
            <span className="uw-item__text">
              <span className="uw-item__name">{item.name}</span>
              <span className="muted">
                {item.exerciseId ? muscleGroupLabel(item.muscleGroup) : "Своё упражнение"}
              </span>
            </span>
            <Button variant="text" onClick={() => setItem(null)} disabled={saving}>
              Заменить
            </Button>
          </div>
        ) : (
          <>
            <input
              type="search"
              value={query}
              maxLength={120}
              placeholder="Например, жим лёжа"
              aria-label="Найти упражнение"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
            {groups.length > 1 ? (
              <div className="uw-chips" role="group" aria-label="Группа мышц">
                <button type="button" aria-pressed={!group} className={`ui-raw uw-chip${group ? "" : " is-on"}`} onClick={() => setGroup("")}>
                  Все
                </button>
                {groups.map((g) => (
                  <button
                    key={g.value}
                    type="button"
                    aria-pressed={group === g.value}
                    className={`ui-raw uw-chip${group === g.value ? " is-on" : ""}`}
                    onClick={() => setGroup(group === g.value ? "" : g.value)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            ) : null}
            {list.length ? (
              <ul className="uw-pick__list assign-form__list">
                {list.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="ui-raw uw-pick__row" onClick={() => choose(fromExercise(e))}>
                      <ExerciseThumb src={e.media_image_url} name={e.name} />
                      <span className="uw-item__text">
                        <span className="uw-item__name">{e.name}</span>
                        <span className="muted">{muscleGroupLabel(e.muscle_group || "other")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="form-field__hint">
                {exercises.length
                  ? "Ничего не найдено. Измените запрос или группу мышц."
                  : "Библиотека пуста. Введите название, чтобы добавить своё упражнение."}
              </p>
            )}
            {search && !hasExactMatch ? (
              <Button className="assign-form__custom" onClick={() => choose(customExercise(search))}>
                Добавить своё: «{search}»
              </Button>
            ) : null}
          </>
        )}
        {errors.item ? <p className="form-field__error" role="alert">{errors.item}</p> : null}
      </section>

      <section className="assign-form__step" aria-label="Дни недели">
        <span className="assign-form__label">Дни недели</span>
        <div className="uw-days" role="group" aria-label="Дни недели">
          {WEEKDAYS.map((d) => {
            const on = chosenDays.includes(d.value);
            return (
              <button
                key={d.value}
                type="button"
                className={`ui-raw uw-day${on ? " is-on" : ""}`}
                aria-label={d.label}
                aria-pressed={on}
                disabled={!activeDays.has(d.value)}
                onClick={() => toggleDay(d.value)}
              >
                {d.short}
              </button>
            );
          })}
        </div>
        {errors.days ? (
          <p className="form-field__error" role="alert">{errors.days}</p>
        ) : (
          <p className="form-field__hint">
            Повторяется каждую неделю.
            {activeDays.size < 7 ? " Доступны только дни из графика клиента." : ""}
          </p>
        )}
      </section>

      {item ? (
        <section className="assign-form__step" aria-label="Нагрузка">
          <span className="assign-form__label">Нагрузка</span>
          <div className="uw-item__load">
            <Stepper label={cardio ? "Раундов" : "Подходы"} value={item.sets} min={1} max={20} onChange={(sets) => patch({ sets })} />
            <Stepper
              label={cardio ? "Минут" : "Повторы"}
              value={item.reps}
              min={1}
              max={cardio ? 119 : 1000}
              step={cardio ? 5 : 1}
              onChange={(reps) => patch({ reps })}
            />
            {item.allowsWeight ? (
              <Stepper label="Вес, кг" value={item.weightKg} min={0} max={1000} step={2.5} decimal onChange={(weightKg) => patch({ weightKg })} />
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="assign-form__foot">
        {item && chosenDays.length ? (
          <p className="assign-form__summary">
            {itemLoad({ ...item, weightKg: Number(item.weightKg) || "" })} · {shortDays(chosenDays)}
          </p>
        ) : null}
        <Button type="submit" variant="primary" className="assign-form__submit" loading={saving} loadingText="Добавление…">
          Добавить упражнение
        </Button>
      </div>
    </form>
  );
}
