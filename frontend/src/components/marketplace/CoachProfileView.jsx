import { useCallback, useEffect, useState } from "react";
import { api } from "../../api/client";
import { formatMoney } from "../../constants/money";
import { ActionBar, Avatar, Button, EmptyState, Field, Sheet, Skeleton, StatusBadge, useDelayedLoading, useUi } from "../ui";
import { normalizeMediaUrl } from "../../utils/mediaUrl";
import Stars from "./Stars";
import { countLabel, formatDateShort, formatDuration, formatRating, formatYears, WORK_FORMAT_LABELS } from "./format";

const MESSAGE_MAX = 1000;

function offerIncludes(o) {
  return [
    o.includesTraining ? "План тренировок" : null,
    o.sessionsPerWeek ? countLabel(o.sessionsPerWeek, "тренировка", "тренировки", "тренировок") + " в неделю" : null,
    o.includesNutrition ? "План питания" : null,
    o.includesChat ? "Чат с тренером" : null,
    o.durationWeeks ? `Программа на ${countLabel(o.durationWeeks, "неделю", "недели", "недель")}` : null,
  ].filter(Boolean);
}

function RatingSummary({ rating, distribution, activeFilter, onFilter }) {
  const total = Object.values(distribution || {}).reduce((a, b) => a + b, 0);
  return (
    <div className="mk-rating-summary">
      <div className="mk-rating-summary__big">
        <span className="mk-rating-summary__value">{formatRating(rating.average)}</span>
        <Stars value={rating.average} size={18} />
        <span className="mk-muted">{countLabel(rating.count, "отзыв", "отзыва", "отзывов")}</span>
      </div>
      <ul className="mk-rating-bars" aria-label="Распределение оценок">
        {[5, 4, 3, 2, 1].map((n) => {
          const count = distribution?.[n] || 0;
          const pct = total ? Math.round((count / total) * 100) : 0;
          return (
            <li key={n}>
              <button
                type="button"
                className={`ui-raw mk-rating-bars__row${activeFilter === n ? " is-on" : ""}`}
                aria-pressed={activeFilter === n}
                disabled={!count}
                onClick={() => onFilter(activeFilter === n ? null : n)}
              >
                <span className="mk-rating-bars__label">{n}</span>
                <span className="mk-rating-bars__track" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
                <span className="mk-rating-bars__count">{count}</span>
                <span className="visually-hidden">
                  {countLabel(count, "отзыв", "отзыва", "отзывов")} с оценкой {n}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Грамота или диплом: миниатюра открывает изображение крупно, PDF открывается в новой вкладке. */
function CertificateItem({ certificate: c }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = normalizeMediaUrl(c.fileUrl);
  const isPdf = /\.pdf$/i.test(url || "");
  const details = [c.issuer, c.issuedYear].filter(Boolean).join(", ");
  return (
    <li className="mk-cert">
      {url && !isPdf && !failed ? (
        <button type="button" className="ui-raw mk-cert__thumb" onClick={() => setOpen(true)} aria-label={`Открыть: ${c.title}`}>
          <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
        </button>
      ) : null}
      <span className="mk-cert__text">
        <span className="mk-cert__title">{c.title}</span>
        {details ? <span className="mk-muted">{details}</span> : null}
        {isPdf ? (
          <a href={url} target="_blank" rel="noreferrer" className="mk-link">
            Открыть PDF
          </a>
        ) : null}
      </span>
      {c.isVerified ? <StatusBadge tone="ok">Проверен</StatusBadge> : <StatusBadge tone="neutral">Не проверен</StatusBadge>}
      <Sheet open={open} onClose={() => setOpen(false)} title={c.title}>
        <img src={url} alt={c.title} className="mk-cert__full" />
      </Sheet>
    </li>
  );
}

function ReviewItem({ review }) {
  return (
    <li className="mk-review">
      <div className="mk-review__head">
        <span className="mk-review__author">{review.author}</span>
        <StatusBadge tone="ok">Проверенный клиент</StatusBadge>
      </div>
      <div className="mk-review__rating">
        <Stars value={review.rating} size={14} />
        <span className="visually-hidden">Оценка {review.rating} из 5.</span>
        <span className="mk-muted">{formatDateShort(review.createdAt)}</span>
      </div>
      <p className="mk-review__meta mk-muted">
        {review.engagementFinished ? "Срок занятий:" : "Занимается"} {formatDuration(review.engagementDays)}
        {review.offerTitle ? `, ${review.offerTitle}` : ""}
      </p>
      {review.text ? <p className="mk-review__text">{review.text}</p> : null}
      {review.coachReply ? (
        <div className="mk-review__reply">
          <span className="mk-review__reply-title">Ответ тренера</span>
          <p>{review.coachReply}</p>
        </div>
      ) : null}
    </li>
  );
}

export default function CoachProfileView({ coachId, onBack, onRequested, onPay, onReview, payingId, engagementsVersion }) {
  const { toast } = useUi();
  const [coach, setCoach] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState(null);
  const [ratingFilter, setRatingFilter] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [offerId, setOfferId] = useState(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const showSkeleton = useDelayedLoading(loading);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = await api.getCatalogCoach(coachId);
      setCoach(data);
      setReviews(data.reviews);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [coachId]);

  // Перезагружаем при изменении заявок (оплата, отмена, отзыв в родителе).
  useEffect(() => {
    load();
  }, [load, engagementsVersion]);

  async function filterReviews(rating) {
    setRatingFilter(rating);
    setReviews(await api.getCatalogReviews(coachId, { rating, limit: 10 }));
  }

  async function loadMore() {
    try {
      setLoadingMore(true);
      const next = await api.getCatalogReviews(coachId, { offset: reviews.items.length, limit: 10, rating: ratingFilter });
      setReviews((r) => ({ ...r, items: [...r.items, ...next.items] }));
    } finally {
      setLoadingMore(false);
    }
  }

  function openRequest(id) {
    setOfferId(id ?? coach?.offers?.[0]?.id ?? null);
    setFormError("");
    setRequestOpen(true);
  }

  async function sendRequest(event) {
    event.preventDefault();
    if (!offerId) {
      setFormError("Выберите тариф");
      return;
    }
    try {
      setSending(true);
      setFormError("");
      await api.requestEngagement({ coachId, offerId, message });
      setRequestOpen(false);
      setMessage("");
      toast("Заявка отправлена");
      await onRequested?.();
      load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSending(false);
    }
  }

  const back = (
    <Button variant="text" className="mk-back" onClick={onBack}>
      ← Все тренеры
    </Button>
  );

  if (error) {
    return (
      <div className="mk-profile">
        {back}
        <EmptyState title="Страница тренера не открылась" text={error} action={<Button variant="secondary" onClick={load}>Повторить</Button>} />
      </div>
    );
  }
  if (!coach) {
    return (
      <div className="mk-profile">
        {back}
        {showSkeleton ? (
          <div className="mk-profile__skeleton">
            <Skeleton variant="circle" width={96} height={96} />
            <Skeleton height={28} width="60%" />
            <Skeleton height={120} />
          </div>
        ) : null}
      </div>
    );
  }

  const v = coach.viewer || {};
  const open = v.openEngagement;
  const cta = (() => {
    if (open?.status === "pending_payment") {
      return (
        <Button variant="primary" block loading={payingId === open.id} loadingText="Счёт…" onClick={() => onPay(open)}>
          Оплатить {formatMoney(open.offer.priceCents, open.offer.currency)}
        </Button>
      );
    }
    if (open?.status === "requested") {
      return <p className="mk-cta-note">Заявка отправлена. Ждём ответа тренера</p>;
    }
    if (open && ["active", "paused"].includes(open.status)) {
      return <p className="mk-cta-note">Вы занимаетесь с этим тренером</p>;
    }
    if (v.canRequest) {
      return (
        <Button variant="primary" block onClick={() => openRequest()}>
          Выбрать тариф
        </Button>
      );
    }
    return v.requestBlockedReason ? <p className="mk-cta-note">{v.requestBlockedReason}</p> : null;
  })();
  const ctaHint = v.canRequest && v.hasOtherCoach ? "После оплаты работа с нынешним тренером завершится" : null;

  return (
    <div className="mk-profile">
      {back}
      <div className="mk-profile__layout">
        <div className="mk-profile__main">
          <header className="mk-profile__hero">
            <Avatar src={coach.photoUrl} name={coach.name} size={96} />
            <div className="mk-profile__hero-text">
              <h2 className="mk-profile__name">{coach.name}</h2>
              {coach.headline ? <p className="mk-profile__headline">{coach.headline}</p> : null}
              <p className="mk-profile__facts">
                {coach.rating.count > 0 ? (
                  <span className="mk-profile__fact">
                    <Stars value={coach.rating.average} size={16} />
                    <strong>{formatRating(coach.rating.average)}</strong>
                    <a href="#mk-reviews" className="mk-link">
                      {countLabel(coach.rating.count, "отзыв", "отзыва", "отзывов")}
                    </a>
                  </span>
                ) : (
                  <span className="mk-profile__fact mk-muted">Пока без отзывов</span>
                )}
                {coach.experienceYears != null ? <span className="mk-profile__fact">Опыт {formatYears(coach.experienceYears)}</span> : null}
                <span className="mk-profile__fact">{WORK_FORMAT_LABELS[coach.workFormat]}{coach.city ? `, ${coach.city}` : ""}</span>
              </p>
              <div className="mk-profile__badges">
                {coach.isPromoted ? <StatusBadge tone="ok">Рекомендуем</StatusBadge> : null}
                {coach.capacity?.isBusy ? <StatusBadge tone="warn">Пока занят</StatusBadge> : null}
                {!coach.isListed ? <StatusBadge tone="neutral">Не в каталоге</StatusBadge> : null}
              </div>
            </div>
          </header>

          {coach.specializations?.length ? (
            <section className="mk-section">
              <h3 className="mk-section__title">Направления</h3>
              <p className="mk-prose">{coach.specializations.map((s) => s.name).join(", ")}</p>
            </section>
          ) : null}

          {coach.bio ? (
            <section className="mk-section">
              <h3 className="mk-section__title">О тренере</h3>
              <p className="mk-prose">{coach.bio}</p>
            </section>
          ) : null}

          {coach.achievements ? (
            <section className="mk-section">
              <h3 className="mk-section__title">Достижения</h3>
              <p className="mk-prose">{coach.achievements}</p>
            </section>
          ) : null}

          {coach.certificates?.length ? (
            <section className="mk-section">
              <h3 className="mk-section__title">Грамоты, дипломы и сертификаты</h3>
              <ul className="mk-certs">
                {coach.certificates.map((c) => (
                  <CertificateItem key={c.id} certificate={c} />
                ))}
              </ul>
            </section>
          ) : null}

          <section className="mk-section" id="mk-reviews" aria-labelledby="mk-reviews-title">
            <h3 className="mk-section__title" id="mk-reviews-title">
              Отзывы
            </h3>
            <p className="mk-muted mk-section__lead">
              Отзывы пишут только клиенты, которые занимались с тренером не меньше недели.
            </p>
            {coach.rating.count > 0 && reviews ? (
              <>
                <RatingSummary rating={coach.rating} distribution={reviews.distribution} activeFilter={ratingFilter} onFilter={filterReviews} />
                <ul className="mk-reviews">
                  {reviews.items.map((r) => (
                    <ReviewItem key={r.id} review={r} />
                  ))}
                </ul>
                {reviews.items.length < reviews.total ? (
                  <Button variant="secondary" loading={loadingMore} loadingText="Загрузка…" onClick={loadMore}>
                    Показать ещё {Math.min(10, reviews.total - reviews.items.length)}
                  </Button>
                ) : null}
              </>
            ) : (
              <EmptyState title="Отзывов пока нет" />
            )}
            {v.reviewableEngagement ? (
              <Button variant="secondary" onClick={() => onReview(v.reviewableEngagement)}>
                Оставить отзыв
              </Button>
            ) : null}
          </section>
        </div>

        <aside className="mk-profile__aside" aria-labelledby="mk-offers-title">
          <h3 className="mk-section__title" id="mk-offers-title">
            Тарифы
          </h3>
          {coach.offers?.length ? (
            <ul className="mk-offers">
              {coach.offers.map((o) => (
                <li key={o.id} className="mk-offer">
                  <div className="mk-offer__head">
                    <span className="mk-offer__title">{o.title}</span>
                    <span className="mk-offer__price">
                      {formatMoney(o.priceCents, o.currency)}
                      <span className="mk-muted">{o.billingPeriod === "month" ? " / мес" : " разово"}</span>
                    </span>
                  </div>
                  {o.description ? <p className="mk-muted">{o.description}</p> : null}
                  <ul className="mk-offer__includes">
                    {offerIncludes(o).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  {v.canRequest ? (
                    <Button variant="secondary" size="sm" aria-label={`Выбрать тариф «${o.title}»`} onClick={() => openRequest(o.id)}>
                      Выбрать
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mk-muted">Тренер ещё не добавил тарифы.</p>
          )}
          <div className="mk-profile__cta">
            {ctaHint ? <p className="mk-muted">{ctaHint}</p> : null}
            {/* Тариф выбирают кнопкой рядом с ним, общая кнопка нужна только на телефоне. */}
            {v.canRequest ? null : cta}
          </div>
        </aside>
      </div>

      {/* Телефон: главное действие всегда под пальцем. */}
      {cta ? (
        <ActionBar className="mk-profile__actionbar" hint={ctaHint}>
          {cta}
        </ActionBar>
      ) : null}

      <Sheet
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title={`Заявка тренеру`}
        footer={
          <Button type="submit" form="mk-request-form" variant="primary" block loading={sending} loadingText="Отправка…">
            Отправить заявку
          </Button>
        }
      >
        <form id="mk-request-form" className="mk-form" onSubmit={sendRequest} noValidate>
          <fieldset className="mk-filters__group">
            <legend>Тариф</legend>
            <div className="mk-radio-list" role="radiogroup" aria-label="Тариф">
              {(coach.offers || []).map((o) => (
                <label key={o.id} className={`mk-radio${offerId === o.id ? " is-on" : ""}`}>
                  <input type="radio" name="offer" checked={offerId === o.id} onChange={() => setOfferId(o.id)} />
                  <span className="mk-radio__body">
                    <span className="mk-offer__title">{o.title}</span>
                    <span className="mk-muted">{offerIncludes(o).join(", ")}</span>
                  </span>
                  <span className="mk-offer__price">
                    {formatMoney(o.priceCents, o.currency)}
                    <span className="mk-muted">{o.billingPeriod === "month" ? " / мес" : ""}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field
            label="Сообщение тренеру"
            value={message}
            maxLength={MESSAGE_MAX}
            hint="Цель, опыт тренировок, ограничения по здоровью"
          >
            <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Например: хочу сбросить 5 кг, занимаюсь дома 3 раза в неделю" />
          </Field>
          <p className="mk-muted">
            Платить нужно, только когда тренер примет заявку.
          </p>
          {formError ? (
            <p className="form-field__error" role="alert">
              {formError}
            </p>
          ) : null}
        </form>
      </Sheet>
    </div>
  );
}
