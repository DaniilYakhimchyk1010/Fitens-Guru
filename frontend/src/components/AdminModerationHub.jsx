import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import { useUi } from "./ui";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import {
  MODERATION_STATUS,
  ModerationBadge,
  WORK_FORMAT_LABELS,
  formatDateTimeRu,
} from "../constants/moderation";
import { HitsNote, ModerationJournal, ReviewsQueue, StopWordsPanel, WorkoutsQueue } from "./moderation/ModerationTools";
import "../styles/aggregator.css";

const FILTERS = ["pending", "rejected", "approved", "blocked", "draft", "all"];

/** Какие решения доступны в каком статусе (зеркало правил сервера). */
const ACTIONS = [
  { id: "approve", label: "Одобрить", from: ["pending"], needsComment: false, tone: "primary" },
  { id: "reject", label: "Вернуть на доработку", from: ["pending"], needsComment: true, tone: "secondary" },
  { id: "block", label: "Заблокировать", from: ["draft", "pending", "approved", "rejected"], needsComment: true, tone: "danger" },
  { id: "unblock", label: "Разблокировать", from: ["blocked"], needsComment: false, tone: "secondary" },
];

function formatYears(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  const word =
    mod10 === 1 && mod100 !== 11
      ? "год"
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? "года"
        : "лет";
  return `${n} ${word}`;
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Что произойдёт после решения — показываем в подтверждении (DESIGN_RULES.md, 8.5). */
const ACTION_CONSEQUENCES = {
  approve: "Тренер сможет оплатить размещение и появиться в каталоге.",
  reject: "Карточка вернётся тренеру вместе с вашим комментарием.",
  block: "Карточка пропадёт из каталога, тренер не сможет её менять.",
  unblock: "Карточка снова попадёт в очередь на проверку.",
};

function CoachDetail({ coachId, onBack, onChanged }) {
  const { confirm } = useUi();
  const [card, setCard] = useState(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .getCoachCardForModeration(coachId)
      .then((c) => !cancelled && setCard(c))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [coachId]);

  async function decide(action) {
    if (action.needsComment && comment.trim().length < 5) {
      setError("Напишите причину (от 5 символов) — её увидит тренер");
      return;
    }
    const verb = action.label.toLowerCase();
    const ok = await confirm({
      title: `${action.label}: ${card.firstName} ${card.lastName}?`.replace(/\s+\?$/, "?"),
      text: ACTION_CONSEQUENCES[action.id],
      confirmLabel: action.label,
      danger: action.tone === "danger",
    });
    if (!ok) return;
    try {
      setBusy(action.id);
      setError("");
      const next = await api.moderateCoachCard(coachId, action.id, comment.trim());
      setCard(next);
      setComment("");
      onChanged?.(`Решение принято: ${verb}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  async function toggleCertificate(cert) {
    try {
      setBusy(`cert-${cert.id}`);
      setError("");
      const updated = await api.verifyCoachCertificate(cert.id, !cert.isVerified);
      setCard((prev) => ({
        ...prev,
        certificates: prev.certificates.map((c) => (c.id === updated.id ? updated : c)),
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  if (!card) {
    return (
      <div className="moderation-detail">
        <button type="button" className="link-btn" onClick={onBack}>
          ← К списку
        </button>
        {error ? <div className="error-box" role="alert">{error}</div> : <p className="muted">Загрузка…</p>}
      </div>
    );
  }

  const status = card.moderation.status;
  const available = ACTIONS.filter((a) => a.from.includes(status));
  const photo = normalizeMediaUrl(card.photoUrl);
  const name = `${card.firstName} ${card.lastName}`.trim();

  return (
    <div className="moderation-detail">
      <button type="button" className="link-btn" onClick={onBack}>
        ← К списку
      </button>

      <header className="moderation-detail__head">
        <div className="moderation-avatar moderation-avatar--lg">
          {photo ? <img src={photo} alt="" /> : <span>{initials(name)}</span>}
        </div>
        <div>
          <h3>{name || card.email}</h3>
          <p className="muted">{card.email}</p>
          <ModerationBadge status={status} />
        </div>
      </header>

      {error ? <div className="error-box" role="alert">{error}</div> : null}

      <dl className="moderation-facts">
        <dt>Описание</dt>
        <dd>{card.headline || <span className="muted">не заполнено</span>}</dd>
        <dt>О себе</dt>
        <dd className="moderation-facts__bio">{card.bio || <span className="muted">не заполнено</span>}</dd>
        <dt>Опыт</dt>
        <dd>{card.experienceYears != null ? formatYears(card.experienceYears) : "—"}</dd>
        <dt>Формат</dt>
        <dd>
          {WORK_FORMAT_LABELS[card.workFormat]}
          {card.city ? `, ${card.city}` : ""}
        </dd>
        <dt>Специализации</dt>
        <dd>
          {card.specializations.length ? (
            <div className="chip-group">
              {card.specializations.map((s) => (
                <span key={s.code} className="chip chip--static">
                  {s.name}
                </span>
              ))}
            </div>
          ) : (
            "—"
          )}
        </dd>
        <dt>Отправлена</dt>
        <dd>{formatDateTimeRu(card.moderation.submittedAt) || "—"}</dd>
        {card.moderation.moderatedAt ? (
          <>
            <dt>Последнее решение</dt>
            <dd>
              {formatDateTimeRu(card.moderation.moderatedAt)}
              {card.moderation.moderatedBy ? `, ${card.moderation.moderatedBy.name}` : ""}
              {card.moderation.comment ? (
                <blockquote className="coach-card-status__comment">{card.moderation.comment}</blockquote>
              ) : null}
            </dd>
          </>
        ) : null}
      </dl>

      <HitsNote hits={card.autoCheck?.hits} />

      {!card.completeness.ready ? (
        <p className="moderation-warning">Не заполнено: {card.completeness.missing.join(", ")}</p>
      ) : null}

      <section className="coach-card-section" aria-labelledby="moderation-certs">
        <h3 id="moderation-certs">Сертификаты ({card.certificates.length})</h3>
        {card.certificates.length ? (
          <ul className="coach-cert-list">
            {card.certificates.map((c) => (
              <li key={c.id} className="coach-cert">
                <div>
                  <strong>{c.title}</strong>
                  <span className="muted">{[c.issuer, c.issuedYear].filter(Boolean).join(", ")}</span>
                </div>
                <div className="coach-cert__aside">
                  {c.fileUrl ? (
                    <a href={c.fileUrl} target="_blank" rel="noreferrer">
                      Открыть файл
                    </a>
                  ) : (
                    <span className="muted">без файла</span>
                  )}
                  <label className="moderation-check">
                    <input
                      type="checkbox"
                      checked={c.isVerified}
                      disabled={busy === `cert-${c.id}`}
                      onChange={() => toggleCertificate(c)}
                    />
                    Проверен
                  </label>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Тренер не добавил сертификаты.</p>
        )}
      </section>

      {available.length ? (
        <section className="coach-card-section moderation-decision" aria-labelledby="moderation-decision">
          <h3 id="moderation-decision">Решение</h3>
          {available.some((a) => a.needsComment) ? (
            <label className="form-field">
              <span>Комментарий для тренера (обязателен при возврате и блокировке)</span>
              <textarea rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
            </label>
          ) : null}
          <form
            className="moderation-decision__buttons"
            onSubmit={(e) => {
              e.preventDefault();
              const primary = available.find((x) => x.tone === "primary");
              if (primary) decide(primary);
            }}
          >
            {available.map((a) => (
              <button
                key={a.id}
                type={a.tone === "primary" ? "submit" : "button"}
                disabled={Boolean(busy)}
                className={a.tone === "danger" ? "danger-btn" : a.tone === "secondary" ? "btn-secondary-ish" : undefined}
                onClick={a.tone === "primary" ? undefined : () => decide(a)}
              >
                {busy === a.id ? "…" : a.label}
              </button>
            ))}
          </form>
        </section>
      ) : null}
    </div>
  );
}

function CoachCardsQueue() {
  const [filter, setFilter] = useState("pending");
  const [data, setData] = useState({ items: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [openCoachId, setOpenCoachId] = useState(null);

  const load = useCallback(async (status) => {
    try {
      setLoading(true);
      setError("");
      setData(await api.getCoachModerationQueue(status));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  if (openCoachId != null) {
    return (
      <CoachDetail
        coachId={openCoachId}
        onBack={() => {
          setOpenCoachId(null);
          load(filter);
        }}
        onChanged={setNotice}
      />
    );
  }

  const totalAll = Object.values(data.counts || {}).reduce((a, b) => a + b, 0);

  return (
    <div className="moderation-hub">
      <div className="segmented-tabs" role="tablist" aria-label="Статус карточек">
        {FILTERS.map((f) => {
          const count = f === "all" ? totalAll : data.counts?.[f] || 0;
          return (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={`segmented-tab agg-seg${filter === f ? " is-active" : ""}`}
              onClick={() => {
                setNotice("");
                setFilter(f);
              }}
            >
              {f === "all" ? "Все" : MODERATION_STATUS[f].label}
              <span className="moderation-count">{count}</span>
            </button>
          );
        })}
      </div>

      {notice ? <p className="coach-card-notice" role="status">{notice}</p> : null}
      {error ? <div className="error-box" role="alert">{error}</div> : null}

      {loading ? (
        <p className="muted">Загрузка…</p>
      ) : data.items.length === 0 ? (
        <p className="muted moderation-empty">
          {filter === "pending" ? "Новых заявок нет." : "Карточек с таким статусом нет."}
        </p>
      ) : (
        <ul className="moderation-list">
          {data.items.map((item) => (
            <li key={item.coachId}>
              <button type="button" className="moderation-item" onClick={() => setOpenCoachId(item.coachId)}>
                <span className="moderation-avatar">
                  {item.photoUrl ? <img src={item.photoUrl} alt="" /> : <span>{initials(item.name)}</span>}
                </span>
                <span className="moderation-item__body">
                  <span className="moderation-item__title">
                    <strong>{item.name}</strong>
                    <ModerationBadge status={item.status} />
                  </span>
                  <span className="muted">{item.headline || item.email}</span>
                  <span className="moderation-item__meta muted">
                    {item.specializations.slice(0, 3).join(", ")}
                    {item.specializations.length > 3 ? ` +${item.specializations.length - 3}` : ""}
                    {item.certificatesCount ? `, сертификатов: ${item.certificatesCount}` : ""}
                    {item.submittedAt ? `, отправлена ${formatDateTimeRu(item.submittedAt)}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SECTIONS = [
  { id: "cards", label: "Карточки тренеров", Component: CoachCardsQueue },
  { id: "workouts", label: "Тренировки", Component: WorkoutsQueue },
  { id: "reviews", label: "Отзывы", Component: ReviewsQueue },
  { id: "words", label: "Стоп-слова", Component: StopWordsPanel },
  { id: "journal", label: "Журнал", Component: ModerationJournal },
];

export default function AdminModerationHub() {
  const [section, setSection] = useState("cards");
  const { Component } = SECTIONS.find((s) => s.id === section);
  return (
    <>
      <nav className="uw-chips mod-nav" aria-label="Разделы модерации">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={section === s.id ? "page" : undefined}
            className={`ui-raw uw-chip${section === s.id ? " is-on" : ""}`}
            onClick={() => setSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <Component />
    </>
  );
}
