import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { Button, EmptyState, Field, StatusBadge, useUi } from "../ui";
import Stars from "./Stars";
import { countLabel, formatDateShort, formatDuration, formatRating } from "./format";
import "../../styles/marketplace.css";

/** Отзывы о тренере в его кабинете: рейтинг, ответы на отзывы, скрытые модератором — с причиной. */
export default function CoachReviewsPanel() {
  const { toast } = useUi();
  const [data, setData] = useState(null);
  const [replyFor, setReplyFor] = useState(null);
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.getMyCoachReviews());
    } catch (err) {
      toast(err.message, { tone: "error" });
    }
  }, [toast]);
  useEffect(() => {
    load();
  }, [load]);

  async function saveReply(event, id) {
    event.preventDefault();
    try {
      setSaving(true);
      await api.replyToReview(id, reply);
      toast(reply.trim() ? "Ответ опубликован" : "Ответ удалён");
      setReplyFor(null);
      load();
    } catch (err) {
      toast(err.message, { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  if (!data) return null;
  return (
    <div className="mk-coach-reviews">
      {data.rating.count ? (
        <p className="mk-coach-reviews__summary">
          <Stars value={data.rating.average} size={18} />
          <strong>{formatRating(data.rating.average)}</strong>
          <span className="mk-muted">{countLabel(data.rating.count, "отзыв", "отзыва", "отзывов")} в каталоге</span>
        </p>
      ) : null}
      {!data.items.length ? (
        <EmptyState
          title="Отзывов пока нет"
          text="Клиент может оставить отзыв через неделю сотрудничества или после его завершения."
        />
      ) : (
        <ul className="mk-reviews">
          {data.items.map((r) => (
            <li key={r.id} className="mk-review">
              <div className="mk-review__head">
                <span className="mk-review__author">{r.author}</span>
                {r.isHidden ? <StatusBadge tone="danger">Скрыт модератором</StatusBadge> : null}
              </div>
              <div className="mk-review__rating">
                <Stars value={r.rating} size={14} />
                <span className="visually-hidden">Оценка {r.rating} из 5.</span>
                <span className="mk-muted">
                  {formatDateShort(r.createdAt)}, {formatDuration(r.engagementDays)} сотрудничества
                </span>
              </div>
              {r.isHidden && r.hiddenReason ? <p className="mk-muted">Причина: {r.hiddenReason}</p> : null}
              {r.text ? <p className="mk-review__text">{r.text}</p> : null}
              {replyFor === r.id ? (
                <form className="mk-form" onSubmit={(e) => saveReply(e, r.id)}>
                  <Field label="Ваш ответ" value={reply} maxLength={1000} hint="Ответ увидят все клиенты в каталоге">
                    <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />
                  </Field>
                  <div className="mk-engagement__actions">
                    <Button type="submit" variant="primary" size="sm" loading={saving} loadingText="Сохранение…">
                      Опубликовать ответ
                    </Button>
                    <Button variant="text" muted size="sm" onClick={() => setReplyFor(null)}>
                      Отмена
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  {r.coachReply ? (
                    <div className="mk-review__reply">
                      <span className="mk-review__reply-title">Ваш ответ</span>
                      <p>{r.coachReply}</p>
                    </div>
                  ) : null}
                  <Button
                    variant="text"
                    size="sm"
                    onClick={() => {
                      setReplyFor(r.id);
                      setReply(r.coachReply || "");
                    }}
                  >
                    {r.coachReply ? "Изменить ответ" : "Ответить"}
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
