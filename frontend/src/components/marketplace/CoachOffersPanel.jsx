import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { formatMoney } from "../../constants/money";
import { Button, EmptyState, Field, Sheet, StatusBadge, useUi } from "../ui";
import "../../styles/marketplace.css";

/** Тарифная сетка тренера: клиент выбирает тариф на странице тренера в каталоге. */
const EMPTY = {
  title: "",
  description: "",
  price: "",
  billingPeriod: "month",
  sessionsPerWeek: "",
  duration: "",
  includesTraining: true,
  includesNutrition: false,
  includesChat: true,
};

function toForm(o) {
  return {
    title: o.title,
    description: o.description,
    price: String(o.price / 100),
    billingPeriod: o.billingPeriod,
    sessionsPerWeek: o.sessionsPerWeek ?? "",
    duration: o.duration ?? "",
    includesTraining: o.includesTraining,
    includesNutrition: o.includesNutrition,
    includesChat: o.includesChat,
  };
}

/** В форме цена в рублях, в API — в копейках. */
const toPayload = (form) => ({ ...form, price: Math.round(Number(String(form.price).replace(",", ".")) * 100) });

export default function CoachOffersPanel() {
  const { toast } = useUi();
  const [offers, setOffers] = useState(null);
  const [editing, setEditing] = useState(null); // null | "new" | offer
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setOffers(await api.getMyCoachOffers());
    } catch (err) {
      setOffers([]);
      toast(err.message, { tone: "error" });
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  function open(offer) {
    setEditing(offer || "new");
    setForm(offer ? toForm(offer) : EMPTY);
    setErrors({});
  }

  function validate() {
    const next = {};
    if (form.title.trim().length < 3) next.title = "Название должно быть не короче 3 символов";
    if (!/^\d{1,6}([.,]\d{1,2})?$/.test(String(form.price).trim()) || Number(String(form.price).replace(",", ".")) <= 0) {
      next.price = "Укажите цену числом, например 45 или 45,50";
    }
    if (!form.includesTraining && !form.includesNutrition) next.includes = "Тариф должен включать тренировки или питание";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function save(event) {
    event.preventDefault();
    if (!validate()) return;
    try {
      setSaving(true);
      if (editing === "new") await api.createCoachOffer(toPayload(form));
      else await api.updateCoachOffer(editing.id, toPayload(form));
      toast(editing === "new" ? "Тариф добавлен" : "Тариф сохранён");
      setEditing(null);
      load();
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  }

  async function toggle(offer) {
    try {
      await api.setCoachOfferActive(offer.id, !offer.isActive);
      toast(offer.isActive ? "Тариф скрыт из каталога" : "Тариф снова в каталоге", {
        action: { label: "Отменить", onClick: () => api.setCoachOfferActive(offer.id, offer.isActive).then(load) },
      });
      load();
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="mk-coach-offers">
      <div className="mk-section__head">
        <p className="mk-muted">
          Клиенты видят тарифы на вашей странице в каталоге. Изменение цены не касается уже начатых сотрудничеств.
        </p>
        <Button variant="primary" onClick={() => open(null)}>
          Добавить тариф
        </Button>
      </div>
      {offers && !offers.length ? (
        <EmptyState
          title="Тарифов пока нет"
          text="Без тарифа клиент не сможет отправить заявку. Добавьте хотя бы один."
        />
      ) : null}
      <ul className="mk-offers mk-offers--manage">
        {(offers || []).map((o) => (
          <li key={o.id} className={`mk-offer${o.isActive ? "" : " is-hidden"}`}>
            <div className="mk-offer__head">
              <span className="mk-offer__title">{o.title}</span>
              <span className="mk-offer__price">
                {formatMoney(o.price, o.currency)}
                <span className="mk-muted">{o.billingPeriod === "month" ? " / мес" : " разово"}</span>
              </span>
            </div>
            <p className="mk-muted">
              {[o.includesTraining && "тренировки", o.includesNutrition && "питание", o.includesChat && "чат"].filter(Boolean).join(", ")}
            </p>
            <div className="mk-engagement__actions">
              {o.isActive ? <StatusBadge tone="ok">В каталоге</StatusBadge> : <StatusBadge tone="neutral">Скрыт</StatusBadge>}
              <Button variant="text" size="sm" onClick={() => open(o)}>
                Изменить
              </Button>
              <Button variant="text" muted size="sm" onClick={() => toggle(o)}>
                {o.isActive ? "Скрыть" : "Показать"}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Sheet
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Новый тариф" : "Изменить тариф"}
        footer={
          <Button type="submit" form="mk-offer-form" variant="primary" block loading={saving} loadingText="Сохранение…">
            {editing === "new" ? "Добавить тариф" : "Сохранить тариф"}
          </Button>
        }
      >
        <form id="mk-offer-form" className="mk-form" onSubmit={save} noValidate>
          <Field label="Название" value={form.title} maxLength={150} error={errors.title}>
            <input value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Например, План тренировок" />
          </Field>
          <div className="form-grid form-grid--2">
            <Field label="Цена, BYN" error={errors.price}>
              <input inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="45" />
            </Field>
            <Field label="Оплата">
              <select value={form.billingPeriod} onChange={(e) => set({ billingPeriod: e.target.value })}>
                <option value="month">Каждый месяц</option>
                <option value="one_time">Разово</option>
              </select>
            </Field>
            <Field label="Тренировок в неделю">
              <input type="number" inputMode="numeric" min="1" max="14" value={form.sessionsPerWeek} onChange={(e) => set({ sessionsPerWeek: e.target.value })} />
            </Field>
            <Field label="Длительность, недель">
              <input type="number" inputMode="numeric" min="1" max="104" value={form.duration} onChange={(e) => set({ duration: e.target.value })} />
            </Field>
          </div>
          <fieldset className="mk-filters__group">
            <legend>Что входит</legend>
            <div className="mk-checks">
              <label className="mk-check">
                <input type="checkbox" checked={form.includesTraining} onChange={(e) => set({ includesTraining: e.target.checked })} />
                <span>План тренировок</span>
              </label>
              <label className="mk-check">
                <input type="checkbox" checked={form.includesNutrition} onChange={(e) => set({ includesNutrition: e.target.checked })} />
                <span>План питания</span>
              </label>
              <label className="mk-check">
                <input type="checkbox" checked={form.includesChat} onChange={(e) => set({ includesChat: e.target.checked })} />
                <span>Чат с тренером</span>
              </label>
            </div>
            {errors.includes ? <p className="form-field__error" role="alert">{errors.includes}</p> : null}
          </fieldset>
          <Field label="Описание" value={form.description} maxLength={1000}>
            <textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} placeholder="Как проходит работа, как часто вы на связи" />
          </Field>
          {errors.form ? <p className="form-field__error" role="alert">{errors.form}</p> : null}
        </form>
      </Sheet>
    </div>
  );
}
