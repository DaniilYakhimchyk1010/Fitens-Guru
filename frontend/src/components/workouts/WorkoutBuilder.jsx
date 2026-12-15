import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../api/client";
import { Button, Field, useUi } from "../ui";
import Layer from "../ui/Layer";
import { MUSCLE_GROUPS, muscleGroupLabel } from "../../constants/muscleGroups";
import { normalizeMediaUrl } from "../../utils/mediaUrl";
import { INT_INPUT_PROPS, digitsOnly } from "../../utils/intInput";
import { hasWeight, isCardio, workoutSummary } from "./workoutFormat";

/**
 * Конструктор тренировки.
 * Десктоп (от 1024 px): слева библиотека, справа тренировка — упражнение добавляется одним нажатием.
 * Телефон: экран тренировки и экран выбора упражнений (data-view), кнопка сохранения закреплена внизу.
 */

const MAX_ITEMS = 30;

const fromExercise = (e) => {
  const item = {
    exerciseId: Number(e.id),
    name: e.name,
    muscleGroup: e.muscle_group || "other",
    loadType: e.load_type || (e.muscle_group === "cardio" ? "cardio" : "weighted"),
    imageUrl: e.media_image_url,
  };
  return isCardio(item)
    ? { ...item, sets: "1", reps: "20", weightKg: "" }
    : { ...item, sets: "3", reps: "10", weightKg: "" };
};

const toDraft = (workout) => ({
  title: workout?.title || "",
  description: workout?.description || "",
  items: (workout?.items || []).map((i) => ({
    ...i,
    sets: String(i.sets),
    reps: String(i.reps),
    weightKg: i.weightKg != null ? String(i.weightKg) : "",
  })),
});

const Icon = ({ d }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

export function ExerciseThumb({ src, name }) {
  const url = normalizeMediaUrl(src || "");
  return (
    <span className="uw-thumb" aria-hidden="true" style={url ? { backgroundImage: `url("${url}")` } : undefined}>
      {url ? null : (name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function Stepper({ label, value, step = 1, min, max, onChange }) {
  const n = Number(value) || 0;
  const move = (delta) => onChange(String(Math.min(max, Math.max(min, n + delta))));
  return (
    <div className="uw-stepper">
      <span className="uw-stepper__label">{label}</span>
      <div className="uw-stepper__control">
        <button type="button" className="ui-raw" aria-label={`${label}: меньше`} disabled={n <= min} onClick={() => move(-step)}>
          −
        </button>
        <input
          {...INT_INPUT_PROPS}
          aria-label={label}
          value={value}
          placeholder={min === 0 ? "0" : undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const digits = digitsOnly(e.target.value);
            onChange(digits === "" ? "" : String(Math.min(max, Number(digits))));
          }}
          onBlur={() => {
            if (value !== "" && n < min) onChange(String(min));
            if (value === "" && min > 0) onChange(String(min));
          }}
        />
        <button type="button" className="ui-raw" aria-label={`${label}: больше`} disabled={n >= max} onClick={() => move(step)}>
          +
        </button>
      </div>
    </div>
  );
}

function ItemCard({ item, index, total, onChange, onMove, onRemove, drag }) {
  const cardio = isCardio(item);
  return (
    <li
      className={`uw-item${drag.over === index ? " is-over" : ""}${drag.from === index ? " is-dragged" : ""}`}
      onDragOver={(e) => {
        if (drag.from == null) return;
        e.preventDefault();
        drag.setOver(index);
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag.drop(index);
      }}
    >
      <div className="uw-item__head">
        <span
          className="uw-item__grip"
          draggable
          title="Перетащите, чтобы изменить порядок"
          aria-hidden="true"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(index));
            drag.start(index);
          }}
          onDragEnd={drag.end}
        >
          {index + 1}
        </span>
        <ExerciseThumb src={item.imageUrl} name={item.name} />
        <span className="uw-item__text">
          <span className="uw-item__name">{item.name}</span>
          <span className="muted">{muscleGroupLabel(item.muscleGroup)}</span>
        </span>
        <span className="uw-item__move">
          <Button variant="icon" aria-label={`${item.name}: выше`} disabled={index === 0} onClick={() => onMove(index, index - 1)}>
            <Icon d="M6 15l6-6 6 6" />
          </Button>
          <Button variant="icon" aria-label={`${item.name}: ниже`} disabled={index === total - 1} onClick={() => onMove(index, index + 1)}>
            <Icon d="M6 9l6 6 6-6" />
          </Button>
        </span>
        <Button variant="icon" className="uw-item__remove" aria-label={`Убрать ${item.name}`} onClick={() => onRemove(index)}>
          <Icon d="M6 6l12 12M18 6L6 18" />
        </Button>
      </div>
      <div className="uw-item__load">
        <Stepper label={cardio ? "Раундов" : "Подходы"} value={item.sets} min={1} max={20} onChange={(sets) => onChange(index, { sets })} />
        <Stepper
          label={cardio ? "Минут" : "Повторы"}
          value={item.reps}
          min={1}
          max={cardio ? 119 : 1000}
          step={cardio ? 5 : 1}
          onChange={(reps) => onChange(index, { reps })}
        />
        {hasWeight(item) ? (
          <Stepper label="Вес, кг" value={item.weightKg} min={0} max={500} step={5} onChange={(weightKg) => onChange(index, { weightKg })} />
        ) : null}
      </div>
    </li>
  );
}

export default function WorkoutBuilder({ open, workout, exercises = [], onClose, onSaved }) {
  const { confirm, toast } = useUi();
  const titleRef = useRef(null);
  const [view, setView] = useState("form"); // form | pick — на десктопе видны оба
  const [draft, setDraft] = useState(() => toDraft(null));
  const [baseline, setBaseline] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [dragFrom, setDragFrom] = useState(null);
  const [dragOver, setDragOver] = useState(null);

  useEffect(() => {
    if (!open) return;
    const next = toDraft(workout);
    setDraft(next);
    setBaseline(JSON.stringify(next));
    setView("form");
    setQuery("");
    setGroup("");
    setErrors({});
  }, [open, workout]);

  const dirty = open && JSON.stringify(draft) !== baseline;
  const chosen = useMemo(() => new Set(draft.items.map((i) => i.exerciseId)), [draft.items]);

  const groups = useMemo(() => {
    const present = new Set(exercises.map((e) => e.muscle_group || "other"));
    return MUSCLE_GROUPS.filter((g) => present.has(g.value));
  }, [exercises]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises
      .filter((e) => !group || (e.muscle_group || "other") === group)
      .filter((e) => !q || String(e.name || "").toLowerCase().includes(q))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  }, [exercises, query, group]);

  const setItems = (update) => {
    setDraft((d) => ({ ...d, items: update(d.items) }));
    setErrors((e) => ({ ...e, items: undefined }));
  };

  function toggleExercise(exercise) {
    const id = Number(exercise.id);
    if (!chosen.has(id) && draft.items.length >= MAX_ITEMS) {
      toast(`В тренировке не больше ${MAX_ITEMS} упражнений`, { tone: "error" });
      return;
    }
    setItems((items) => (chosen.has(id) ? items.filter((i) => i.exerciseId !== id) : [...items, fromExercise(exercise)]));
  }

  function move(from, to) {
    setItems((items) => {
      const next = [...items];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  }

  const drag = {
    from: dragFrom,
    over: dragOver,
    start: setDragFrom,
    setOver: setDragOver,
    end: () => {
      setDragFrom(null);
      setDragOver(null);
    },
    drop: (to) => {
      if (dragFrom != null && dragFrom !== to) move(dragFrom, to);
      setDragFrom(null);
      setDragOver(null);
    },
  };

  async function handleClose() {
    if (view === "pick" && window.matchMedia("(max-width: 1023px)").matches) {
      setView("form");
      return;
    }
    if (dirty) {
      const ok = await confirm({
        title: "Выйти без сохранения?",
        text: "Изменения в тренировке пропадут.",
        confirmLabel: "Выйти",
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  }

  async function save(e) {
    e.preventDefault();
    const next = {};
    if (draft.title.trim().length < 3) next.title = "Название — от 3 символов";
    if (!draft.items.length) next.items = "Добавьте хотя бы одно упражнение";
    setErrors(next);
    if (Object.keys(next).length) {
      if (next.title) titleRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        items: draft.items.map((i) => ({
          exerciseId: i.exerciseId,
          sets: Number(i.sets) || 1,
          reps: Number(i.reps) || 1,
          weightKg: i.weightKg === "" ? null : Number(i.weightKg),
        })),
      };
      const saved = workout ? await api.updateUserWorkout(workout.id, payload) : await api.createUserWorkout(payload);
      onSaved(saved, !workout);
    } catch (err) {
      toast(err.message || "Не удалось сохранить тренировку", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  const count = draft.items.length;

  return (
    <Layer open={open} onClose={handleClose} kind="sheet" labelledBy="uw-builder-title" panelClassName="uw-builder">
      <form className="uw-builder__frame" data-view={view} onSubmit={save} noValidate>
        <header className="uw-builder__head">
          <Button variant="icon" className="uw-builder__back" aria-label="К тренировке" onClick={() => setView("form")}>
            <Icon d="M15 6l-6 6 6 6" />
          </Button>
          <h2 id="uw-builder-title">
            <span className="uw-builder__title-form">{workout ? "Изменить тренировку" : "Новая тренировка"}</span>
            <span className="uw-builder__title-pick">Упражнения</span>
          </h2>
          <Button variant="icon" aria-label="Закрыть конструктор" onClick={handleClose}>
            <Icon d="M6 6l12 12M18 6L6 18" />
          </Button>
        </header>

        <div className="uw-builder__body">
          <section className="uw-pick" aria-label="Выбор упражнений">
            <input
              type="search"
              value={query}
              placeholder="Найти упражнение"
              aria-label="Найти упражнение"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            />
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
            {list.length ? (
              <ul className="uw-pick__list">
                {list.map((e) => {
                  const on = chosen.has(Number(e.id));
                  return (
                    <li key={e.id}>
                      <button type="button" aria-pressed={on} className={`ui-raw uw-pick__row${on ? " is-on" : ""}`} onClick={() => toggleExercise(e)}>
                        <ExerciseThumb src={e.media_image_url} name={e.name} />
                        <span className="uw-item__text">
                          <span className="uw-item__name">{e.name}</span>
                          <span className="muted">{muscleGroupLabel(e.muscle_group)}</span>
                        </span>
                        <span className="uw-pick__mark" aria-hidden="true">
                          <Icon d={on ? "M5 12l5 5 9-10" : "M12 5v14M5 12h14"} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted uw-empty-line">Ничего не найдено</p>
            )}
          </section>

          <section className="uw-form" aria-label="Тренировка">
            <Field label="Название" error={errors.title} value={draft.title} maxLength={100}>
              <input
                ref={titleRef}
                value={draft.title}
                placeholder="Верх тела"
                autoComplete="off"
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value });
                  setErrors({ ...errors, title: undefined });
                }}
              />
            </Field>
            <Field label="Описание" value={draft.description} maxLength={500}>
              <textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </Field>

            {count ? (
              <ul className="uw-items">
                {draft.items.map((item, index) => (
                  <ItemCard
                    key={item.exerciseId}
                    item={item}
                    index={index}
                    total={count}
                    drag={drag}
                    onChange={(i, patch) => setItems((items) => items.map((x, k) => (k === i ? { ...x, ...patch } : x)))}
                    onMove={move}
                    onRemove={(i) => setItems((items) => items.filter((_, k) => k !== i))}
                  />
                ))}
              </ul>
            ) : (
              <p className={`uw-form__empty${errors.items ? " is-error" : ""}`} role={errors.items ? "alert" : undefined}>
                {errors.items || "Упражнений пока нет"}
              </p>
            )}
            <Button variant="secondary" block className="uw-form__add" onClick={() => setView("pick")}>
              Добавить упражнения
            </Button>
          </section>
        </div>

        <footer className="uw-builder__bar">
          <span className="muted">{workoutSummary(draft.items)}</span>
          <Button variant="primary" className="uw-builder__done" onClick={() => setView("form")}>
            Готово
          </Button>
          <Button type="submit" variant="primary" className="uw-builder__save" loading={saving} loadingText="Сохранение…">
            Сохранить
          </Button>
        </footer>
      </form>
    </Layer>
  );
}
