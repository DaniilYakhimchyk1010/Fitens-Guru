import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { formatDateLongRu, formatDays, formatMoney } from "../constants/money";
import MockCheckoutModal from "./MockCheckoutModal";
import "../styles/aggregator.css";

const PAYMENT_STATUS = {
  paid: { label: "Оплачено", tone: "ok" },
  pending: { label: "Ожидает оплаты", tone: "warn" },
  failed: { label: "Платёж отклонён", tone: "danger" },
  canceled: { label: "Отменено", tone: "neutral" },
  expired: { label: "Просрочен", tone: "neutral" },
  refunded: { label: "Возврат", tone: "neutral" },
};

/** Через сколько дней до конца показывать «Заканчивается». */
const ENDING_SOON_DAYS = 3;

function planFeatures(plan) {
  const lines = ["Карточка в каталоге тренеров", "Заявки и оплаты от клиентов"];
  if (plan.catalogPriority > 0) lines.push("Выше в списке каталога");
  if (plan.hasBadge) lines.push("Значок «Рекомендуем» на карточке");
  return lines;
}

function primaryLabel(plan, subscription) {
  const price = formatMoney(plan.priceCents, plan.currency);
  if (!subscription?.isActive) return `Оплатить ${price}`;
  if (subscription.plan?.code === plan.code) return `Продлить за ${price}`;
  return `Перейти за ${price}`;
}

/** Итог оплаты одной строкой: срок или дата, до которой продлится размещение. */
function afterPaymentText(plan, subscription) {
  if (!subscription?.isActive) return `В каталоге на ${formatDays(plan.periodDays)}`;
  if (subscription.plan?.code === plan.code) {
    return `Продление до ${formatDateLongRu(
      new Date(new Date(subscription.periodEnd).getTime() + plan.periodDays * 86400000)
    )}`;
  }
  return "Остаток текущего тарифа перейдёт в новый";
}

function VisibilityStatus({ listing }) {
  const sub = listing.subscription;
  if (listing.visibleInCatalog && sub) {
    const endingSoon = sub.daysLeft <= ENDING_SOON_DAYS;
    return (
      <div className={`listing-status ${endingSoon ? "listing-status--warn" : "listing-status--ok"}`} role="status">
        <span className={`moderation-badge moderation-badge--${endingSoon ? "warn" : "ok"}`}>
          {endingSoon ? "Заканчивается" : "Активно"}
        </span>
        <p className="listing-status__main">Вы в каталоге до {formatDateLongRu(sub.periodEnd)}</p>
        <p className="muted">
          Тариф «{sub.plan?.name}», осталось {formatDays(sub.daysLeft)}
        </p>
      </div>
    );
  }
  return (
    <div className="listing-status listing-status--off" role="status">
      <span className="moderation-badge moderation-badge--neutral">Не в каталоге</span>
      <p className="listing-status__main">{listing.hiddenReason}</p>
    </div>
  );
}

export default function CoachListingHub({ onOpenCard }) {
  const [listing, setListing] = useState(null);
  const [selectedCode, setSelectedCode] = useState("");
  const [checkoutToken, setCheckoutToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      const next = await api.getMyListing();
      setListing(next);
      setSelectedCode((prev) => prev || next.subscription?.plan?.code || next.plans[0]?.code || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function startCheckout(planCode) {
    try {
      setBusy(true);
      setError("");
      setNotice("");
      const { checkoutToken: token } = await api.startListingCheckout(planCode);
      setCheckoutToken(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckoutDone(result) {
    setCheckoutToken("");
    if (result?.status === "paid") setNotice("Оплата прошла — карточка в каталоге");
    else if (result?.status === "canceled") setNotice("Оплата отменена, деньги не списаны");
    await load();
    if (result?.retry) startCheckout(selectedCode);
  }

  if (loading) {
    return (
      <div className="listing-hub" aria-busy="true">
        <div className="skeleton skeleton--block" />
        <div className="skeleton skeleton--block" />
      </div>
    );
  }
  if (!listing) {
    return (
      <div className="listing-hub">
        <div className="error-box" role="alert">
          {error || "Не удалось загрузить размещение"}
        </div>
        <button type="button" className="btn-secondary-ish" onClick={load}>
          Повторить
        </button>
      </div>
    );
  }

  const selectedPlan = listing.plans.find((p) => p.code === selectedCode) || listing.plans[0];
  const sub = listing.subscription;
  const blockedReason = !listing.canPurchase
    ? listing.moderationStatus === "blocked"
      ? "Карточка заблокирована"
      : "Доступно после одобрения карточки"
    : !listing.checkoutAvailable
      ? "Оплата временно недоступна."
      : "";

  return (
    <div className="listing-hub">
      <VisibilityStatus listing={listing} />

      {notice ? (
        <p className="coach-card-notice" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}

      <section className="coach-card-section" aria-labelledby="listing-plans">
        <h3 id="listing-plans">Тариф размещения</h3>
        <div className="listing-plans">
          {listing.plans.map((plan) => {
            const on = plan.code === selectedPlan?.code;
            const current = sub?.isActive && sub.plan?.code === plan.code;
            return (
              <label key={plan.code} className={`listing-plan${on ? " listing-plan--on" : ""}`}>
                <input
                  type="radio"
                  name="listing-plan"
                  className="listing-plan__radio"
                  value={plan.code}
                  checked={on}
                  onChange={() => setSelectedCode(plan.code)}
                />
                <span className="listing-plan__head">
                  <strong>{plan.name}</strong>
                  {current ? <span className="moderation-badge moderation-badge--ok">Текущий</span> : null}
                </span>
                <span className="listing-plan__price">
                  {formatMoney(plan.priceCents, plan.currency)}
                  <small> / {formatDays(plan.periodDays)}</small>
                </span>
                <ul className="listing-plan__features">
                  {planFeatures(plan).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </label>
            );
          })}
        </div>
      </section>

      {selectedPlan ? (
        <form
          className="listing-action"
          onSubmit={(e) => {
            e.preventDefault();
            startCheckout(selectedPlan.code);
          }}
        >
          <p className="listing-action__hint">
            {blockedReason || afterPaymentText(selectedPlan, sub)}
          </p>
          <button type="submit" disabled={Boolean(blockedReason) || busy}>
            {busy ? "Оформление…" : primaryLabel(selectedPlan, sub)}
          </button>
          {!listing.canPurchase && listing.moderationStatus !== "blocked" && onOpenCard ? (
            <button type="button" className="link-btn" onClick={onOpenCard}>
              Перейти к карточке
            </button>
          ) : null}
        </form>
      ) : null}

      <section className="coach-card-section" aria-labelledby="listing-history">
        <h3 id="listing-history">История оплат</h3>
        {listing.payments.length ? (
          <ul className="listing-payments">
            {listing.payments.map((p) => {
              const meta = PAYMENT_STATUS[p.status] || { label: p.status, tone: "neutral" };
              return (
                <li key={p.id} className="listing-payment">
                  <div>
                    <strong>{p.productName}</strong>
                    <span className="muted">{formatDateLongRu(p.paidAt || p.createdAt)}</span>
                  </div>
                  <div className="listing-payment__aside">
                    <span className="listing-payment__amount">{formatMoney(p.amountCents, p.currency)}</span>
                    <span className={`moderation-badge moderation-badge--${meta.tone}`}>{meta.label}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">Оплат пока не было.</p>
        )}
      </section>

      {checkoutToken ? <MockCheckoutModal token={checkoutToken} onDone={handleCheckoutDone} /> : null}
    </div>
  );
}
