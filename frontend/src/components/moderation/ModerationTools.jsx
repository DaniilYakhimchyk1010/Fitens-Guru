import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { Button, EmptyState, Field, Sheet, SkeletonList, StatusBadge, useUi } from "../ui";
import { formatDateTimeRu } from "../../constants/moderation";
import { itemLoad, workoutSummary } from "../workouts/workoutFormat";

/** Разделы модерации администратора, кроме карточек тренеров: тренировки, отзывы, стоп-слова, журнал. */

const MIN_REASON = 5;
const ON_REVIEW_REASON = "На проверке у модератора"; // = reviewsService.ON_REVIEW_REASON

function Filter({ label, options, value, onChange }) {
  return (
    <div className="uw-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          className={`ui-raw uw-chip${value === o.id ? " is-on" : ""}`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function HitsNote({ hits }) {
  if (!hits?.length) return null;
  return (
    <div className="mod-hits">
      <strong>Найдено автопроверкой</strong>
      <ul>
        {hits.map((h, i) => (
          <li key={`${h.field}-${h.found}-${i}`}>
            {h.field}: «{h.found}»{h.kind === "contact" ? ", контакты" : ""}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Причина отказа: одна шторка для тренировок и отзывов. */
function ReasonSheet({ open, title, label, confirmLabel, onClose, onSubmit }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setReason("");
    setError("");
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    if (reason.trim().length < MIN_REASON) {
      setError(`Напишите причину, хотя бы ${MIN_REASON} символов`);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(reason.trim());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form className="uw-sheet" onSubmit={submit}>
        <Field label={label} error={error} value={reason} maxLength={500}>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
          />
        </Field>
        <Button type="submit" variant="danger" block loading={busy}>
          {confirmLabel}
        </Button>
      </form>
    </Sheet>
  );
}

/** Загрузка списка с учётом фильтра; поздний ответ прежнего фильтра отбрасывается. */
function useList(fetcher, key) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setError("");
    fetcher(key)
      .then((data) => !cancelled && setItems(data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [fetcher, key, version]);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { items, setItems, error, reload };
}

/* ——— Тренировки ——— */

const WORKOUT_FILTERS = [
  { id: "review", label: "На проверке" },
  { id: "public", label: "Опубликованы" },
  { id: "rejected", label: "Отклонены" },
];
const fetchWorkouts = (status) => api.getWorkoutsForModeration(status);

export function WorkoutsQueue() {
  const { toast } = useUi();
  const [status, setStatus] = useState("review");
  const { items, setItems, error, reload } = useList(fetchWorkouts, status);
  const [rejecting, setRejecting] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function approve(w) {
    setBusyId(w.id);
    try {
      await api.moderateWorkout(w.id, "approve");
      toast("Тренировка опубликована");
      reload();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mod-section">
      <Filter
        label="Статус"
        options={WORKOUT_FILTERS}
        value={status}
        onChange={(next) => {
          setItems(null);
          setStatus(next);
        }}
      />
      {error ? (
        <EmptyState title="Не удалось загрузить тренировки" text={error} action={<Button onClick={reload}>Повторить</Button>} />
      ) : !items ? (
        <SkeletonList rows={3} avatar={false} />
      ) : !items.length ? (
        <EmptyState title={status === "review" ? "Проверять нечего" : "Тренировок нет"} />
      ) : (
        <ul className="mod-list">
          {items.map((w) => (
            <li key={w.id} className="mod-card">
              <div>
                <h3 className="mod-card__title">{w.title}</h3>
                <p className="muted mod-card__meta">
                  {w.author}, {workoutSummary(w.items)}
                </p>
              </div>
              {w.description ? <p className="mod-card__text">{w.description}</p> : null}
              <details className="mod-card__details">
                <summary>Упражнения</summary>
                <ul>
                  {w.items.map((i) => (
                    <li key={i.exerciseId}>
                      {i.name}, {itemLoad(i)}
                    </li>
                  ))}
                </ul>
              </details>
              <HitsNote hits={w.hits} />
              {w.statusComment ? <p className="muted mod-card__text">Причина: {w.statusComment}</p> : null}
              {status === "rejected" ? null : (
                <div className="mod-card__actions">
                  {status === "review" ? (
                    <Button variant="primary" loading={busyId === w.id} onClick={() => approve(w)}>
                      Опубликовать
                    </Button>
                  ) : null}
                  <Button variant="secondary" onClick={() => setRejecting(w)}>
                    {status === "review" ? "Отклонить" : "Снять с публикации"}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <ReasonSheet
        open={Boolean(rejecting)}
        title={rejecting?.title || ""}
        label="Причина, её увидит автор"
        confirmLabel={status === "review" ? "Отклонить" : "Снять с публикации"}
        onClose={() => setRejecting(null)}
        onSubmit={async (reason) => {
          await api.moderateWorkout(rejecting.id, "reject", reason);
          setRejecting(null);
          toast("Автор получит уведомление с причиной");
          reload();
        }}
      />
    </div>
  );
}

/* ——— Отзывы ——— */

const REVIEW_FILTERS = [
  { id: "1", label: "Скрытые" },
  { id: "0", label: "Опубликованы" },
];
const fetchReviews = async (hidden) => {
  const rows = await api.getReviewsForModeration(hidden);
  const waits = (r) => (r.hiddenReason === ON_REVIEW_REASON ? 0 : 1);
  return [...rows].sort((a, b) => waits(a) - waits(b));
};

export function ReviewsQueue() {
  const { toast } = useUi();
  const [hidden, setHidden] = useState("1");
  const { items, setItems, error, reload } = useList(fetchReviews, hidden);
  const [hiding, setHiding] = useState(null);
  const [busyId, setBusyId] = useState(null);

  async function publish(r) {
    setBusyId(r.id);
    try {
      await api.setReviewHidden(r.id, false);
      toast("Отзыв опубликован");
      reload();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mod-section">
      <Filter
        label="Статус"
        options={REVIEW_FILTERS}
        value={hidden}
        onChange={(next) => {
          setItems(null);
          setHidden(next);
        }}
      />
      {error ? (
        <EmptyState title="Не удалось загрузить отзывы" text={error} action={<Button onClick={reload}>Повторить</Button>} />
      ) : !items ? (
        <SkeletonList rows={3} avatar={false} />
      ) : !items.length ? (
        <EmptyState title={hidden === "1" ? "Скрытых отзывов нет" : "Отзывов нет"} />
      ) : (
        <ul className="mod-list">
          {items.map((r) => {
            const waiting = r.hiddenReason === ON_REVIEW_REASON;
            return (
              <li key={r.id} className="mod-card">
                <div className="mod-card__row">
                  <h3 className="mod-card__title">
                    {r.rating} из 5, тренер {r.coachName}
                  </h3>
                  {waiting ? <StatusBadge tone="warn">На проверке</StatusBadge> : null}
                </div>
                {r.text ? <p className="mod-card__text">{r.text}</p> : <p className="muted mod-card__text">Без текста</p>}
                {r.isHidden && !waiting ? <p className="muted mod-card__text">Причина: {r.hiddenReason}</p> : null}
                <div className="mod-card__actions">
                  {r.isHidden ? (
                    <Button variant="primary" loading={busyId === r.id} onClick={() => publish(r)}>
                      Опубликовать
                    </Button>
                  ) : null}
                  {!r.isHidden || waiting ? (
                    <Button variant="secondary" onClick={() => setHiding(r)}>
                      {waiting ? "Отклонить" : "Скрыть"}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ReasonSheet
        open={Boolean(hiding)}
        title="Скрыть отзыв"
        label="Причина, её увидят клиент и тренер"
        confirmLabel="Скрыть"
        onClose={() => setHiding(null)}
        onSubmit={async (reason) => {
          await api.setReviewHidden(hiding.id, true, reason);
          setHiding(null);
          toast("Отзыв скрыт");
          reload();
        }}
      />
    </div>
  );
}

/* ——— Автопроверка и стоп-слова ——— */

const ACTION_LABELS = { block: "Запретить", review: "На проверку" };
const VERDICTS = {
  ok: { tone: "ok", label: "Будет опубликовано" },
  review: { tone: "warn", label: "Уйдёт на проверку" },
  block: { tone: "danger", label: "Будет отклонено" },
};

export function StopWordsPanel() {
  const { confirm, toast } = useUi();
  const [settings, setSettings] = useState(null);
  const [words, setWords] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState({ phrases: "", action: "block" });
  const [draftError, setDraftError] = useState("");
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [sample, setSample] = useState("");
  const [checked, setChecked] = useState(null);

  const load = useCallback(async () => {
    try {
      setError("");
      const [s, w] = await Promise.all([api.getModerationSettings(), api.getStopWords()]);
      setSettings(s);
      setWords(w);
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <EmptyState title="Не удалось загрузить настройки" text={error} action={<Button onClick={load}>Повторить</Button>} />;
  if (!settings || !words) return <SkeletonList rows={4} avatar={false} />;

  const attempt = async (fn) => {
    try {
      await fn();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  };
  const toggle = (key) =>
    attempt(async () => setSettings(await api.updateModerationSettings({ ...settings, [key]: !settings[key] })));

  async function add(e) {
    e.preventDefault();
    setAdding(true);
    try {
      setWords(await api.addStopWords(draft));
      setDraft({ ...draft, phrases: "" });
      setChecked(null);
      toast("Список обновлён");
    } catch (err) {
      setDraftError(err.message);
    } finally {
      setAdding(false);
    }
  }

  async function remove(word) {
    const ok = await confirm({ title: `Удалить «${word.phrase}»?`, confirmLabel: "Удалить", danger: true });
    if (ok) await attempt(async () => setWords(await api.deleteStopWord(word.id)));
  }

  const q = query.trim().toLowerCase();
  const visible = words.filter((w) => w.phrase.includes(q));

  return (
    <div className="mod-section mod-words">
      <div className="mod-words__side">
        <section className="mod-block" aria-labelledby="mod-auto">
          <h3 id="mod-auto">Автопроверка</h3>
          <label className="mod-toggle">
            <input type="checkbox" checked={settings.autoApprove} onChange={() => toggle("autoApprove")} />
            <span>
              Публиковать без администратора, если нарушений нет
              <small className="muted">Фото и сертификаты тренеров автоматически не проверяются</small>
            </span>
          </label>
          <label className="mod-toggle">
            <input type="checkbox" checked={settings.checkContacts} onChange={() => toggle("checkContacts")} />
            <span>Отправлять на проверку тексты с телефонами, почтой и ссылками</span>
          </label>
        </section>

        <section className="mod-block" aria-labelledby="mod-add">
          <h3 id="mod-add">Добавить слова</h3>
          <form className="uw-sheet" onSubmit={add}>
            <Field label="Слова или фразы" hint="Через запятую. Звёздочка в конце ищет все окончания: казино*" error={draftError}>
              <textarea
                rows={3}
                value={draft.phrases}
                onChange={(e) => {
                  setDraft({ ...draft, phrases: e.target.value });
                  setDraftError("");
                }}
              />
            </Field>
            <Field label="Что делать с текстом">
              <select value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })}>
                <option value="block">Запретить</option>
                <option value="review">Отправить на проверку</option>
              </select>
            </Field>
            <Button type="submit" variant="primary" loading={adding}>
              Добавить
            </Button>
          </form>
        </section>

        <section className="mod-block" aria-labelledby="mod-test">
          <h3 id="mod-test">Проверить текст</h3>
          <form
            className="uw-sheet"
            onSubmit={(e) => {
              e.preventDefault();
              attempt(async () => setChecked(await api.checkModerationText(sample)));
            }}
          >
            <Field label="Текст">
              <textarea
                rows={3}
                value={sample}
                onChange={(e) => {
                  setSample(e.target.value);
                  setChecked(null);
                }}
              />
            </Field>
            <Button type="submit" variant="secondary" disabled={!sample.trim()}>
              Проверить
            </Button>
            {checked ? (
              <div className="mod-result" role="status">
                <StatusBadge tone={VERDICTS[checked.verdict].tone}>
                  {checked.verdict === "ok" && !settings.autoApprove ? "Нарушений нет" : VERDICTS[checked.verdict].label}
                </StatusBadge>
                {checked.hits.length ? <span>{checked.hits.map((h) => `«${h.found}»`).join(", ")}</span> : null}
              </div>
            ) : null}
          </form>
        </section>
      </div>

      <section className="mod-block" aria-labelledby="mod-list">
        <h3 id="mod-list">Стоп-слова: {words.length}</h3>
        <input type="search" value={query} placeholder="Найти слово" aria-label="Найти слово" onChange={(e) => setQuery(e.target.value)} />
        {visible.length ? (
          <ul className="mod-wordlist">
            {visible.map((w) => (
              <li key={w.id}>
                <span className="mod-wordlist__phrase">{w.phrase}</span>
                <select
                  aria-label={`Действие для «${w.phrase}»`}
                  value={w.action}
                  onChange={(e) => {
                    const action = e.target.value;
                    attempt(async () => setWords(await api.updateStopWord(w.id, action)));
                  }}
                >
                  {Object.entries(ACTION_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <Button variant="icon" aria-label={`Удалить «${w.phrase}»`} onClick={() => remove(w)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{words.length ? "Ничего не найдено" : "Список пуст"}</p>
        )}
      </section>
    </div>
  );
}

/* ——— Журнал ——— */

const ENTITY_LABELS = { coach_card: "Карточка тренера", review: "Отзыв", workout: "Тренировка" };
const DECISIONS = {
  approve: { tone: "ok", label: "Опубликовано" },
  review: { tone: "warn", label: "На проверку" },
  reject: { tone: "danger", label: "Отклонено" },
};
const fetchEvents = () => api.getModerationEvents();

export function ModerationJournal() {
  const { items, error, reload } = useList(fetchEvents, "");
  if (error) return <EmptyState title="Не удалось загрузить журнал" text={error} action={<Button onClick={reload}>Повторить</Button>} />;
  if (!items) return <SkeletonList rows={4} avatar={false} />;
  if (!items.length) return <EmptyState title="Автоматических решений пока нет" />;
  return (
    <ul className="mod-list mod-list--single">
      {items.map((e) => (
        <li key={e.id} className="mod-card">
          <div className="mod-card__row">
            <h3 className="mod-card__title">{e.title || ENTITY_LABELS[e.entity]}</h3>
            <StatusBadge tone={DECISIONS[e.decision]?.tone}>{DECISIONS[e.decision]?.label || e.decision}</StatusBadge>
          </div>
          <p className="muted mod-card__meta">
            {[ENTITY_LABELS[e.entity], e.author, formatDateTimeRu(e.createdAt)].filter(Boolean).join(", ")}
          </p>
          {e.reason ? <p className="mod-card__text">{e.reason}</p> : null}
        </li>
      ))}
    </ul>
  );
}
