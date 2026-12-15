import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { formatMoney } from "../../constants/money";
import { Avatar, Button, Field, Sheet, StatusBadge, useUi } from "../ui";
import { formatDateShort } from "./format";
import "../../styles/marketplace.css";

/**
 * «Требуют внимания» на экране клиентов тренера (DESIGN_RULES.md, 9 → Тренер → Клиенты):
 * новые заявки из каталога и заявки, ждущие оплаты клиентом.
 */
export default function CoachRequestsPanel({ onChanged, onCountChange }) {
  const { toast } = useUi();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const load = useCallback(async () => {
    try {
      const rows = await api.getCoachEngagements("open");
      setItems(rows);
      onCountChange?.(rows.filter((r) => r.status === "requested").length);
    } catch {
      setItems([]);
    }
  }, [onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  async function accept(e) {
    try {
      setBusy(e.id);
      const updated = await api.acceptEngagement(e.id);
      toast(updated.status === "active" ? `${e.client.name} теперь ваш клиент` : "Заявка принята — ждём оплату клиента");
      await load();
      onChanged?.();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  async function reject(event) {
    event.preventDefault();
    if (reason.trim().length < 5) {
      setReasonError("Напишите клиенту причину — от 5 символов");
      return;
    }
    try {
      setBusy(rejecting.id);
      await api.rejectEngagement(rejecting.id, reason.trim());
      toast("Заявка отклонена, клиент получил уведомление");
      setRejecting(null);
      setReason("");
      load();
    } catch (err) {
      setReasonError(err.message);
    } finally {
      setBusy(null);
    }
  }

  if (!items.length) return null;
  return (
    <section className="mk-section mk-requests" aria-labelledby="mk-requests-title">
      <h2 className="mk-section__title" id="mk-requests-title">
        Заявки из каталога
      </h2>
      <ul className="mk-engagements">
        {items.map((e) => (
          <li key={e.id} className="mk-engagement">
            <div className="mk-engagement__who">
              <Avatar name={e.client.name} size={44} />
              <span>
                <span className="mk-engagement__name">{e.client.name}</span>
                <span className="mk-muted">
                  {e.offer.title}, {formatMoney(e.offer.priceCents, e.offer.currency)}
                  {e.offer.billingPeriod === "month" ? " / мес" : ""}, {formatDateShort(e.requestedAt)}
                </span>
              </span>
            </div>
            <div className="mk-engagement__state">
              <StatusBadge tone="warn">{e.statusLabel}</StatusBadge>
              {e.clientMessage ? <span className="mk-engagement__message">«{e.clientMessage}»</span> : null}
            </div>
            {e.status === "requested" ? (
              <div className="mk-engagement__actions">
                <Button variant="primary" size="sm" loading={busy === e.id} loadingText="Принимаем…" onClick={() => accept(e)}>
                  Принять заявку
                </Button>
                <Button
                  variant="text"
                  muted
                  size="sm"
                  onClick={() => {
                    setRejecting(e);
                    setReason("");
                    setReasonError("");
                  }}
                >
                  Отклонить
                </Button>
              </div>
            ) : (
              <p className="mk-muted mk-engagement__note">Клиент получил счёт. Сотрудничество начнётся после оплаты.</p>
            )}
          </li>
        ))}
      </ul>

      <Sheet
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title="Отклонить заявку"
        footer={
          <Button type="submit" form="mk-reject-form" variant="danger" block loading={busy === rejecting?.id} loadingText="Отправка…">
            Отклонить заявку
          </Button>
        }
      >
        <form id="mk-reject-form" className="mk-form" onSubmit={reject} noValidate>
          <p className="mk-muted">{rejecting?.client.name} увидит причину и сможет выбрать другого тренера.</p>
          <Field label="Причина" value={reason} maxLength={1000} error={reasonError}>
            <textarea rows={3} value={reason} onChange={(ev) => setReason(ev.target.value)} placeholder="Например: нет свободного времени на офлайн-тренировки" />
          </Field>
        </form>
      </Sheet>
    </section>
  );
}
