import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { formatDateLongRu, formatMoney } from "../constants/money";
import "../styles/aggregator.css";

/**
 * Учебная касса — полноэкранный поток оплаты: подтверждение → результат.
 * Деньги не списываются, полей карты нет: исход (успех или отказ банка) выбирает пользователь,
 * чтобы можно было показать оба сценария.
 *
 * onDone(result) вызывается при закрытии кассы: result.status = paid | failed | canceled | expired;
 * result.retry = true — пользователь нажал «Попробовать снова» после отказа.
 */
export default function MockCheckoutModal({ token, onDone }) {
  const [checkout, setCheckout] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const headingRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getMockCheckout(token)
      .then((c) => !cancelled && setCheckout(c))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [checkout, result]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  async function complete(outcome) {
    try {
      setBusy(outcome);
      setError("");
      const next = await api.completeMockCheckout(token, outcome);
      if (outcome === "cancel") {
        onDone(next);
        return;
      }
      setResult(next);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  function close() {
    if (result) {
      onDone(result);
      return;
    }
    if (checkout?.status === "pending") {
      complete("cancel");
      return;
    }
    onDone(checkout || { status: "canceled" });
  }

  const pending = checkout?.status === "pending";
  const amount = checkout ? formatMoney(checkout.amountCents, checkout.currency) : "";

  let body;
  if (result?.status === "paid") {
    body = (
      <div className="checkout-result checkout-result--ok">
        <h2 ref={headingRef} tabIndex={-1}>
          Оплата прошла
        </h2>
        {result.engagement ? (
          <p>
            Сотрудничество с тренером началось
            {result.engagement.currentPeriodEnd ? (
              <>
                {" "}— оплачено до <strong>{formatDateLongRu(result.engagement.currentPeriodEnd)}</strong>
              </>
            ) : null}
            . План появится на главной, когда тренер его составит.
          </p>
        ) : (
          <p>
            В каталоге до <strong>{formatDateLongRu(result.subscription?.periodEnd)}</strong>
          </p>
        )}
      </div>
    );
  } else if (result?.status === "failed") {
    body = (
      <div className="checkout-result checkout-result--fail">
        <h2 ref={headingRef} tabIndex={-1}>
          Платёж отклонён
        </h2>
        <p>Деньги не списаны.</p>
      </div>
    );
  } else if (!checkout) {
    body = error ? (
      <div className="error-box" role="alert">
        {error}
      </div>
    ) : (
      <p className="muted">Загрузка счёта…</p>
    );
  } else if (!pending) {
    body = (
      <div className="checkout-result checkout-result--fail">
        <h2 ref={headingRef} tabIndex={-1}>
          {checkout.status === "expired" ? "Счёт просрочен" : "Счёт уже закрыт"}
        </h2>
        <p>Оформите оплату заново.</p>
      </div>
    );
  } else {
    body = (
      <>
        <h2 ref={headingRef} tabIndex={-1} className="checkout-title">
          Подтверждение оплаты
        </h2>
        <dl className="checkout-summary">
          <dt>Что оплачиваете</dt>
          <dd>{checkout.productName}</dd>
          <dt>Получатель</dt>
          <dd>{checkout.payee}</dd>
          <dt>Сумма</dt>
          <dd className="checkout-summary__amount">{amount}</dd>
        </dl>
        <p className="checkout-note">
          Учебная оплата, счёт действует {checkout.expiresInMinutes} мин
        </p>
        {error ? (
          <div className="error-box" role="alert">
            {error}
          </div>
        ) : null}
        <button
          type="button"
          className="link-btn checkout-decline"
          disabled={Boolean(busy)}
          onClick={() => complete("decline")}
        >
          {busy === "decline" ? "Отправка…" : "Отклонить платёж (проверка ошибки)"}
        </button>
      </>
    );
  }

  return (
    <div className="checkout-screen" role="dialog" aria-modal="true" aria-label="Учебная касса">
      <header className="checkout-head">
        <button type="button" className="link-btn" disabled={Boolean(busy)} onClick={close}>
          {result || !pending ? "← Назад" : "← Отмена"}
        </button>
        <span className="checkout-head__title">Учебная касса</span>
      </header>
      <div className="checkout-body">{body}</div>
      <form
        className="checkout-action"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending && !result) complete("success");
          else if (result?.status === "failed") onDone({ ...result, retry: true });
          else close();
        }}
      >
        <button type="submit" disabled={Boolean(busy) || (!checkout && !error && !result)}>
          {pending && !result
            ? busy === "success"
              ? "Оплата…"
              : `Оплатить ${amount}`
            : result?.status === "failed"
              ? "Попробовать снова"
              : "Готово"}
        </button>
      </form>
    </div>
  );
}
