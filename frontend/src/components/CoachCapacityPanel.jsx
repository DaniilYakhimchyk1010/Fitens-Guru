import { useEffect, useId, useState } from "react";
import { api } from "../api/client";
import { Button, StatusBadge, useUi } from "./ui";

const LIMIT_MIN = 1;
const LIMIT_MAX = 200;

function pluralClients(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "клиент";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "клиента";
  return "клиентов";
}

/** Пометка набора клиентов — одна и та же в кабинете тренера, у админа и в каталоге. */
export function CapacityBadge({ capacity }) {
  if (!capacity) return null;
  return capacity.isBusy ? (
    <StatusBadge tone="warn">Пока занят</StatusBadge>
  ) : (
    <StatusBadge tone="ok">Принимает клиентов</StatusBadge>
  );
}

/**
 * Набор клиентов: тренер сам решает, сколько клиентов ведёт одновременно.
 * Лимит не проходит модерацию и меняется в любой момент.
 */
export default function CoachCapacityPanel() {
  const { toast } = useUi();
  const inputId = useId();
  const hintId = useId();
  const [capacity, setCapacity] = useState(null);
  const [draft, setDraft] = useState("");
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getMyCoachCapacity()
      .then((data) => {
        if (cancelled) return;
        setCapacity(data);
        setDraft(String(data.limit));
      })
      .catch((err) => !cancelled && setLoadError(err.message || "Не удалось загрузить лимит"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadError) {
    return (
      <section className="coach-card-section coach-capacity" aria-label="Набор клиентов">
        <h3>Набор клиентов</h3>
        <p className="error-box" role="alert">{loadError}</p>
      </section>
    );
  }
  if (!capacity) return null;

  const parsed = Number(draft);
  const valid = draft !== "" && Number.isInteger(parsed) && parsed >= LIMIT_MIN && parsed <= LIMIT_MAX;
  const dirty = valid && parsed !== capacity.limit;
  const fill = Math.min(100, Math.round((capacity.activeClients / capacity.limit) * 100));

  function step(delta) {
    const base = valid ? parsed : capacity.limit;
    setDraft(String(Math.min(LIMIT_MAX, Math.max(LIMIT_MIN, base + delta))));
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!dirty) return;
    setSaving(true);
    try {
      const next = await api.setMyCoachCapacity(parsed);
      setCapacity(next);
      setDraft(String(next.limit));
      toast("Лимит сохранён");
    } catch (err) {
      toast(err.message || "Не удалось сохранить лимит", { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="coach-card-section coach-capacity" aria-labelledby={`${inputId}-title`}>
      <div className="coach-capacity__head">
        <h3 id={`${inputId}-title`}>Набор клиентов</h3>
        <CapacityBadge capacity={capacity} />
      </div>

      <div className="coach-capacity__meter">
        <p className="coach-capacity__count">
          <strong>{capacity.activeClients}</strong> из {capacity.limit} {pluralClients(capacity.limit)}
        </p>
        <div
          className={`coach-capacity__bar${capacity.isBusy ? " is-full" : ""}`}
          role="progressbar"
          aria-label="Занято мест"
          aria-valuemin={0}
          aria-valuemax={capacity.limit}
          aria-valuenow={Math.min(capacity.activeClients, capacity.limit)}
        >
          <span style={{ width: `${fill}%` }} />
        </div>
      </div>

      <form className="coach-capacity__form" onSubmit={handleSave} noValidate>
        <label htmlFor={inputId}>Лимит клиентов</label>
        <div className="coach-capacity__controls">
          <div className="coach-capacity__stepper">
            <Button
              variant="icon"
              aria-label="Уменьшить лимит"
              onClick={() => step(-1)}
              disabled={saving || (valid && parsed <= LIMIT_MIN)}
            >
              −
            </Button>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={LIMIT_MIN}
              max={LIMIT_MAX}
              step={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              aria-invalid={!valid}
              aria-describedby={!valid ? hintId : undefined}
              disabled={saving}
            />
            <Button
              variant="icon"
              aria-label="Увеличить лимит"
              onClick={() => step(1)}
              disabled={saving || (valid && parsed >= LIMIT_MAX)}
            >
              +
            </Button>
          </div>
          <Button type="submit" variant="secondary" disabled={!dirty} loading={saving} loadingText="Сохранение…">
            Сохранить
          </Button>
        </div>
        {!valid ? (
          <p id={hintId} className="coach-capacity__hint is-error">
            От {LIMIT_MIN} до {LIMIT_MAX}
          </p>
        ) : null}
      </form>
    </section>
  );
}
