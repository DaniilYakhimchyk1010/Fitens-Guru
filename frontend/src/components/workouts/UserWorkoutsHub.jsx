import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { Button, EmptyState, Sheet, SkeletonList, StatusBadge, useUi } from "../ui";
import { MUSCLE_GROUPS, muscleGroupLabel } from "../../constants/muscleGroups";
import WorkoutBuilder, { ExerciseThumb } from "./WorkoutBuilder";
import { WEEKDAYS, clearPendingWorkout, itemLoad, peekPendingWorkout, plural, workoutLink, workoutSummary } from "./workoutFormat";

/**
 * Свои тренировки клиента (section="mine") и тренировки других пользователей (section="public").
 * Своя тренировка: собрать, поставить в план по дням недели, опубликовать. Чужая: посмотреть и сохранить себе.
 */

const STATUS = {
  public: { label: "Опубликована", tone: "ok" },
  review: { label: "На проверке", tone: "warn" },
  rejected: { label: "Не опубликована", tone: "danger" },
};

const daysLine = (weekdays) => WEEKDAYS.filter((d) => weekdays.includes(d.value)).map((d) => d.short).join(", ");
const savedLine = (n) => `Сохранили ${n} ${plural(n, "раз", "раза", "раз")}`;

function musclesLine(items) {
  const groups = [...new Set(items.map((i) => i.muscleGroup))];
  return groups.slice(0, 3).map(muscleGroupLabel).join(", ") + (groups.length > 3 ? ` и ещё ${groups.length - 3}` : "");
}

function WorkoutCard({ workout, onOpen, children }) {
  return (
    <li className="uw-card">
      <button type="button" className="ui-raw uw-card__main" onClick={onOpen}>
        <span className="uw-card__thumbs">
          {workout.items.slice(0, 4).map((i) => (
            <ExerciseThumb key={i.exerciseId} src={i.imageUrl} name={i.name} />
          ))}
        </span>
        <span className="uw-card__title">{workout.title}</span>
        <span className="muted uw-card__meta">{workoutSummary(workout.items)}</span>
        <span className="muted uw-card__meta">{musclesLine(workout.items)}</span>
      </button>
      {children}
    </li>
  );
}

function ExerciseList({ items }) {
  return (
    <ol className="uw-detail__list">
      {items.map((i, n) => (
        <li key={`${i.exerciseId}-${n}`}>
          <ExerciseThumb src={i.imageUrl} name={i.name} />
          <span className="uw-item__text">
            <span className="uw-item__name">{i.name}</span>
            <span className="muted">{itemLoad(i)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ——— Шторка «В план» ——— */

function ScheduleSheet({ workout, canSelfPlan, onClose, onSaved }) {
  const { toast } = useUi();
  const [days, setDays] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (workout) setDays(workout.weekdays);
  }, [workout]);

  async function save(next) {
    setSaving(true);
    try {
      const saved = await api.scheduleUserWorkout(workout.id, next);
      toast(next.length ? `В плане: ${daysLine(next)}` : "Тренировка убрана из плана");
      onSaved(saved);
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  const planned = workout?.weekdays.length > 0;
  return (
    <Sheet open={Boolean(workout)} onClose={onClose} title={`В какие дни: ${workout?.title || ""}`}>
      {workout ? (
        <div className="uw-sheet">
          {canSelfPlan ? (
            <div className="uw-days" role="group" aria-label="Дни недели">
              {WEEKDAYS.map((d) => {
                const on = days.includes(d.value);
                return (
                  <button
                    key={d.value}
                    type="button"
                    aria-label={d.label}
                    aria-pressed={on}
                    className={`ui-raw uw-day${on ? " is-on" : ""}`}
                    onClick={() => setDays((prev) => (on ? prev.filter((x) => x !== d.value) : [...prev, d.value]))}
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="muted uw-sheet__text">План тренировок составляет ваш тренер.</p>
          )}
          {canSelfPlan ? (
            <Button variant="primary" block loading={saving} loadingText="Сохранение…" disabled={!days.length} onClick={() => save(days)}>
              {planned ? "Сохранить" : "Добавить в план"}
            </Button>
          ) : null}
          {planned ? (
            <Button variant="secondary" block disabled={saving} onClick={() => save([])}>
              Убрать из плана
            </Button>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}

/* ——— Шторка «Поделиться» ——— */

function ShareSheet({ workout, onClose, onSaved }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);

  async function setPublished(published) {
    setBusy(true);
    try {
      const saved = await api.publishUserWorkout(workout.id, published);
      // О публикации говорит сама шторка: она остаётся открытой.
      if (!published) toast("Тренировку больше никто не видит");
      onSaved(saved, published);
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(workoutLink(workout.id));
      toast("Ссылка скопирована");
    } catch {
      toast("Не удалось скопировать ссылку", { tone: "error" });
    }
  }

  async function shareLink() {
    try {
      await navigator.share({ title: workout.title, url: workoutLink(workout.id) });
    } catch {
      /* пользователь закрыл системное окно */
    }
  }

  const status = workout?.status;
  const link = workout ? workoutLink(workout.id) : "";
  return (
    <Sheet open={Boolean(workout)} onClose={onClose} title="Поделиться тренировкой">
      {workout ? (
        <div className="uw-sheet">
          {status === "public" ? (
            <>
              <p className="uw-sheet__text" role="status">
                Тренировка опубликована, её видят все пользователи.
                {workout.copiesCount ? ` ${savedLine(workout.copiesCount)}.` : ""}
              </p>
              {link && navigator.share ? (
                <Button variant="primary" block onClick={shareLink}>
                  Отправить ссылку
                </Button>
              ) : null}
              {link ? (
                <Button variant={navigator.share ? "secondary" : "primary"} block onClick={copyLink}>
                  Скопировать ссылку
                </Button>
              ) : null}
              <Button variant="secondary" block loading={busy} onClick={() => setPublished(false)}>
                Снять с публикации
              </Button>
            </>
          ) : status === "review" ? (
            <>
              <p className="uw-sheet__text">Тренировку проверяет администратор. Решение придёт в уведомления.</p>
              <Button variant="secondary" block loading={busy} onClick={() => setPublished(false)}>
                Отозвать
              </Button>
            </>
          ) : (
            <>
              {status === "rejected" ? (
                <p className="uw-sheet__text">
                  Администратор не опубликовал тренировку: {workout.statusComment}
                </p>
              ) : (
                <p className="uw-sheet__text">Тренировку увидят все пользователи. Автор: {workout.author}</p>
              )}
              <Button variant="primary" block loading={busy} loadingText="Проверка…" onClick={() => setPublished(true)}>
                {status === "rejected" ? "Отправить ещё раз" : "Опубликовать"}
              </Button>
            </>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

/* ——— Мои тренировки ——— */

function MyWorkouts({ exercises, canSelfPlan, startCreating, onCreatingHandled, onPlanChanged }) {
  const { confirm, toast } = useUi();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [builder, setBuilder] = useState(null); // { workout: null | {...} }
  const [openId, setOpenId] = useState(null);
  const [scheduleId, setScheduleId] = useState(null);
  const [shareId, setShareId] = useState(null);

  const load = useCallback(async () => {
    try {
      setError("");
      setItems(await api.getMyUserWorkouts());
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!startCreating) return;
    setBuilder({ workout: null });
    onCreatingHandled?.();
  }, [startCreating, onCreatingHandled]);

  const byId = (id) => items?.find((w) => w.id === id) || null;
  const replace = (saved) => setItems((prev) => prev.map((w) => (w.id === saved.id ? saved : w)));
  const opened = byId(openId);

  async function handleSaved(saved, isNew) {
    setBuilder(null);
    await load();
    if (isNew && canSelfPlan) {
      setScheduleId(saved.id); // без уведомления: оно закрыло бы дни недели в шторке
      return;
    }
    toast("Тренировка сохранена");
    if (!isNew && saved.weekdays.length) onPlanChanged?.();
  }

  async function duplicate(workout) {
    try {
      await api.copyUserWorkout(workout.id);
      setOpenId(null);
      toast("Копия создана");
      await load();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  async function remove(workout) {
    const ok = await confirm({
      title: `Удалить «${workout.title}»?`,
      text: workout.weekdays.length ? "Тренировка пропадёт и из плана. Выполненное останется в истории." : undefined,
      confirmLabel: "Удалить",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteUserWorkout(workout.id);
      setOpenId(null);
      setItems((prev) => prev.filter((w) => w.id !== workout.id));
      toast("Тренировка удалена");
      if (workout.weekdays.length) onPlanChanged?.();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  const canSchedule = (w) => canSelfPlan || w.weekdays.length > 0;
  const actions = (w) => (
    <div className="uw-card__actions">
      {canSchedule(w) ? (
        <Button variant="secondary" size="sm" onClick={() => setScheduleId(w.id)}>
          {w.weekdays.length ? `План: ${daysLine(w.weekdays)}` : "В план"}
        </Button>
      ) : null}
      <Button variant="secondary" size="sm" onClick={() => setShareId(w.id)}>
        Поделиться
      </Button>
    </div>
  );

  return (
    <>
      {error ? (
        <EmptyState title="Не удалось загрузить тренировки" text={error} action={<Button onClick={load}>Повторить</Button>} />
      ) : !items ? (
        <SkeletonList rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="Своих тренировок пока нет"
          action={
            <Button variant="primary" onClick={() => setBuilder({ workout: null })}>
              Собрать тренировку
            </Button>
          }
        />
      ) : (
        <>
          <div className="uw-toolbar">
            <Button variant="primary" onClick={() => setBuilder({ workout: null })}>
              Собрать тренировку
            </Button>
          </div>
          <ul className="uw-grid">
            {items.map((w) => (
              <WorkoutCard key={w.id} workout={w} onOpen={() => setOpenId(w.id)}>
                {STATUS[w.status] ? <StatusBadge tone={STATUS[w.status].tone}>{STATUS[w.status].label}</StatusBadge> : null}
                {actions(w)}
              </WorkoutCard>
            ))}
          </ul>
        </>
      )}

      <Sheet
        open={Boolean(opened)}
        onClose={() => setOpenId(null)}
        title={opened?.title || ""}
        footer={
          opened ? (
            <Button
              variant="primary"
              block
              onClick={() => {
                setOpenId(null);
                setBuilder({ workout: opened });
              }}
            >
              Изменить
            </Button>
          ) : null
        }
      >
        {opened ? (
          <div className="uw-detail">
            <p className="muted uw-sheet__text">{workoutSummary(opened.items)}</p>
            {opened.description ? <p className="uw-sheet__text">{opened.description}</p> : null}
            <ExerciseList items={opened.items} />
            <div className="uw-detail__extra">
              <Button variant="text" onClick={() => duplicate(opened)}>
                Создать копию
              </Button>
              <Button variant="text" className="uw-danger" onClick={() => remove(opened)}>
                Удалить
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <ScheduleSheet
        workout={byId(scheduleId)}
        canSelfPlan={canSelfPlan}
        onClose={() => setScheduleId(null)}
        onSaved={(saved) => {
          replace(saved);
          setScheduleId(null);
          onPlanChanged?.();
        }}
      />
      <ShareSheet
        workout={byId(shareId)}
        onClose={() => setShareId(null)}
        onSaved={(saved, published) => {
          replace(saved);
          // После публикации шторка остаётся открытой: в ней появилась ссылка.
          if (!published) setShareId(null);
        }}
      />
      <WorkoutBuilder
        open={Boolean(builder)}
        workout={builder?.workout || null}
        exercises={exercises}
        onClose={() => setBuilder(null)}
        onSaved={handleSaved}
      />
    </>
  );
}

/* ——— Тренировки пользователей ——— */

function PublicWorkouts({ onOpenMine }) {
  const { toast } = useUi();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const [sort, setSort] = useState("popular");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () => {
        api
          .getPublicWorkouts({ q: query.trim(), muscle, sort })
          .then((res) => {
            if (cancelled) return;
            setError("");
            setData(res);
          })
          .catch((err) => !cancelled && setError(err.message));
      },
      query ? 300 : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, muscle, sort]);

  // Пришли по ссылке на тренировку.
  useEffect(() => {
    const id = peekPendingWorkout();
    if (!id) return;
    clearPendingWorkout();
    api
      .getUserWorkout(id)
      .then(setOpened)
      .catch((err) => toast(err.message, { tone: "error" }));
  }, [toast]);

  async function loadMore() {
    setBusy(true);
    try {
      const res = await api.getPublicWorkouts({ q: query.trim(), muscle, sort, offset: data.items.length });
      setData({ items: [...data.items, ...res.items], hasMore: res.hasMore });
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function saveCopy() {
    setBusy(true);
    try {
      const copy = await api.copyUserWorkout(opened.id);
      const patch = (w) => (w.id === opened.id ? { ...w, myCopyId: copy.id, copiesCount: w.copiesCount + 1 } : w);
      setData((d) => (d ? { ...d, items: d.items.map(patch) } : d));
      setOpened(null);
      toast("Сохранено в «Мои тренировки»", { action: { label: "Открыть", onClick: onOpenMine } });
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const filtered = Boolean(query.trim() || muscle);
  return (
    <>
      <div className="uw-filters">
        <input type="search" value={query} placeholder="Поиск" aria-label="Поиск по названию или упражнению" onChange={(e) => setQuery(e.target.value)} />
        <select value={sort} aria-label="Порядок" onChange={(e) => setSort(e.target.value)}>
          <option value="popular">Популярные</option>
          <option value="new">Новые</option>
        </select>
      </div>
      <div className="uw-chips" role="group" aria-label="Группа мышц">
        <button type="button" aria-pressed={!muscle} className={`ui-raw uw-chip${muscle ? "" : " is-on"}`} onClick={() => setMuscle("")}>
          Все
        </button>
        {MUSCLE_GROUPS.filter((g) => g.value !== "other").map((g) => (
          <button
            key={g.value}
            type="button"
            aria-pressed={muscle === g.value}
            className={`ui-raw uw-chip${muscle === g.value ? " is-on" : ""}`}
            onClick={() => setMuscle(muscle === g.value ? "" : g.value)}
          >
            {g.label}
          </button>
        ))}
      </div>

      {error ? (
        <EmptyState title="Не удалось загрузить тренировки" text={error} />
      ) : !data ? (
        <SkeletonList rows={3} />
      ) : data.items.length === 0 ? (
        <EmptyState title={filtered ? "Ничего не найдено" : "Опубликованных тренировок пока нет"} />
      ) : (
        <>
          <ul className="uw-grid">
            {data.items.map((w) => (
              <WorkoutCard key={w.id} workout={w} onOpen={() => setOpened(w)}>
                <span className="uw-card__foot">
                  <span>{w.isMine ? "Ваша тренировка" : w.author}</span>
                  <span className="muted">{w.myCopyId ? "Есть у вас" : w.copiesCount ? savedLine(w.copiesCount) : ""}</span>
                </span>
              </WorkoutCard>
            ))}
          </ul>
          {data.hasMore ? (
            <Button variant="secondary" loading={busy} onClick={loadMore}>
              Показать ещё
            </Button>
          ) : null}
        </>
      )}

      <Sheet
        open={Boolean(opened)}
        onClose={() => setOpened(null)}
        title={opened?.title || ""}
        footer={
          !opened ? null : opened.isMine || opened.myCopyId ? (
            <Button variant="secondary" block onClick={onOpenMine}>
              Открыть в «Мои тренировки»
            </Button>
          ) : (
            <Button variant="primary" block loading={busy} onClick={saveCopy}>
              Сохранить себе
            </Button>
          )
        }
      >
        {opened ? (
          <div className="uw-detail">
            <p className="muted uw-sheet__text">
              {opened.author}, {workoutSummary(opened.items)}
            </p>
            {opened.description ? <p className="uw-sheet__text">{opened.description}</p> : null}
            <ExerciseList items={opened.items} />
          </div>
        ) : null}
      </Sheet>
    </>
  );
}

export default function UserWorkoutsHub({ section, onSectionChange, ...props }) {
  return (
    <section className="uw-hub" aria-label={section === "mine" ? "Мои тренировки" : "Тренировки пользователей"}>
      {section === "mine" ? <MyWorkouts {...props} /> : <PublicWorkouts onOpenMine={() => onSectionChange("mine")} />}
    </section>
  );
}
