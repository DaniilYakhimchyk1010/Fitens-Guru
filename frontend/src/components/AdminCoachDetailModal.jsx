import ChatMedia from "./chat/ChatMedia";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { normalizeMediaUrl } from "../utils/mediaUrl";
import { CapacityBadge } from "./CoachCapacityPanel";

function formatWhen(value) {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

function CoachCardPreview({ coach, onOpen }) {
  const name = `${coach.firstName || ""} ${coach.lastName || ""}`.trim() || coach.email || "Тренер";
  const initial = (coach.firstName || name || "?").slice(0, 1);
  const photo = normalizeMediaUrl(coach.photoUrl);
  return (
    <button type="button" className="coach-admin-card coach-admin-card--preview" onClick={onOpen}>
      <div className="coach-admin-card__photo">
        {photo ? (
          <img
            src={photo}
            alt=""
            onError={(e) => {
              e.currentTarget.style.display = "none";
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.hidden = false;
            }}
          />
        ) : null}
        <span aria-hidden="true" hidden={Boolean(photo)}>
          {initial}
        </span>
      </div>
      <div className="coach-admin-card__preview-meta">
        <strong>{name}</strong>
        {coach.ageYears != null ? <span className="muted">{coach.ageYears} лет</span> : null}
        {coach.achievements ? (
          <span className="muted coach-admin-card__preview-achievements">{coach.achievements}</span>
        ) : null}
        {coach.capacity ? (
          <span className="coach-admin-card__capacity">
            <CapacityBadge capacity={coach.capacity} />
            <span className="muted">
              {coach.capacity.activeClients} из {coach.capacity.limit}
            </span>
          </span>
        ) : null}
      </div>
    </button>
  );
}

function ProfileEditor({ coach, draft, saving, onDraftChange, onSubmit }) {
  const safeDraft = draft || {
    firstName: "",
    lastName: "",
    ageYears: "",
    achievements: "",
    photoFile: null,
  };
  return (
    <form
      className="admin-coach-detail__profile"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <aside className="admin-coach-detail__photo">
        <label className="admin-coach-detail__photo-box">
          {normalizeMediaUrl(coach.photoUrl) ? (
            <img src={normalizeMediaUrl(coach.photoUrl)} alt="" />
          ) : (
            <span aria-hidden="true">{(safeDraft.firstName || "?").slice(0, 1)}</span>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            aria-label="Загрузить фото"
            onChange={(e) => onDraftChange({ photoFile: e.target.files?.[0] || null })}
          />
        </label>
        {safeDraft.photoFile ? (
          <span className="muted admin-coach-detail__photo-status">Фото выбрано</span>
        ) : null}
      </aside>
      <div className="admin-coach-detail__fields">
        <label className="form-field">
          <span>Имя</span>
          <input
            required
            value={safeDraft.firstName}
            onChange={(e) => onDraftChange({ firstName: e.target.value })}
          />
        </label>
        <label className="form-field">
          <span>Фамилия</span>
          <input
            required
            value={safeDraft.lastName}
            onChange={(e) => onDraftChange({ lastName: e.target.value })}
          />
        </label>
        <label className="form-field">
          <span>Возраст</span>
          <input
            type="number"
            min={16}
            max={100}
            value={safeDraft.ageYears}
            placeholder="Например, 32"
            onChange={(e) => onDraftChange({ ageYears: e.target.value })}
          />
        </label>
        <label className="form-field admin-coach-detail__full">
          <span>Достижения</span>
          <textarea
            rows={3}
            value={safeDraft.achievements}
            placeholder="Сертификаты, опыт, специализация…"
            onChange={(e) => onDraftChange({ achievements: e.target.value })}
          />
        </label>
        <div className="admin-coach-detail__readonly admin-coach-detail__full">
          <span className="muted">Email</span>
          <strong>{coach.email || "—"}</strong>
        </div>
        <div className="admin-coach-detail__actions admin-coach-detail__full">
          <button type="submit" disabled={saving}>
            {saving ? "Сохранение…" : "Сохранить"}
          </button>
        </div>
      </div>
    </form>
  );
}

export { CoachCardPreview };

export default function AdminCoachDetailModal({
  open,
  coachId,
  draft,
  saving,
  onDraftChange,
  onSaveProfile,
  onClose,
  onCoachUpdated,
}) {
  const [tab, setTab] = useState("profile");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState(null);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [chatItems, setChatItems] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    if (!open || !coachId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        setTab("profile");
        setSelectedClientId("");
        setChatItems([]);
        const data = await api.getAdminCoachOverview(coachId);
        if (cancelled) return;
        setOverview(data);
        onCoachUpdated?.(data?.coach);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Не удалось загрузить данные тренера");
          setOverview(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, coachId]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !coachId || !selectedClientId) {
      setChatItems([]);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        setChatLoading(true);
        setError("");
        const data = await api.getAdminCoachChat(coachId, selectedClientId);
        if (!cancelled) setChatItems(Array.isArray(data?.items) ? data.items : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Не удалось загрузить диалог");
          setChatItems([]);
        }
      } finally {
        if (!cancelled) setChatLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, coachId, selectedClientId]);

  if (!open) return null;

  const coach = overview?.coach || null;
  const clients = overview?.clients || [];
  const activity = overview?.activity || [];
  const title =
    coach != null
      ? `${coach.firstName || ""} ${coach.lastName || ""}`.trim() || coach.email || "Тренер"
      : "Карточка тренера";

  return (
    <div className="settings-modal-root" role="presentation">
      <div className="settings-modal-backdrop" role="presentation" onClick={onClose} />
      <div
        className="settings-modal-dialog card settings-modal-dialog--admin-coach"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-coach-detail-title"
      >
        <div className="settings-modal-head">
          <h2 id="admin-coach-detail-title">{title}</h2>
          <button type="button" className="settings-modal-close" aria-label="Закрыть" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="settings-modal-body admin-coach-detail">
          <div className="admin-coach-detail__tabs" role="tablist" aria-label="Разделы карточки тренера">
            {[
              { id: "profile", label: "Карточка" },
              { id: "history", label: "История" },
              { id: "chats", label: "Диалоги" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`admin-coach-detail__tab${tab === item.id ? " is-active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error ? (
            <div className="error-box" role="alert">
              {error}
            </div>
          ) : null}
          {loading ? <p className="muted">Загрузка…</p> : null}

          {!loading && coach && tab === "profile" ? (
            <ProfileEditor
              coach={coach}
              draft={draft}
              saving={saving}
              onDraftChange={onDraftChange}
              onSubmit={async () => {
                await onSaveProfile?.();
                try {
                  const data = await api.getAdminCoachOverview(coachId);
                  setOverview(data);
                  onCoachUpdated?.(data?.coach);
                } catch (err) {
                  setError(err.message || "Не удалось обновить карточку");
                }
              }}
            />
          ) : null}

          {!loading && tab === "history" ? (
            <section className="admin-coach-detail__history" aria-label="История действий">
              {activity.length === 0 ? (
                <p className="muted">Пока нет зафиксированных действий.</p>
              ) : (
                <ul className="admin-coach-detail__timeline">
                  {activity.map((item, index) => (
                    <li key={`${item.kind}-${item.occurredAt}-${index}`}>
                      <div className="admin-coach-detail__timeline-head">
                        <strong>{item.label}</strong>
                        <span className="muted">{formatWhen(item.occurredAt)}</span>
                      </div>
                      {item.relatedUserName ? (
                        <p className="muted">Клиент: {item.relatedUserName}</p>
                      ) : null}
                      {item.title ? <p>{item.title}</p> : null}
                      {item.detail ? <p className="muted">{item.detail}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          {!loading && tab === "chats" ? (
            <section className="admin-coach-detail__chats" aria-label="Диалоги с клиентами">
              {clients.length === 0 ? (
                <p className="muted">У тренера пока нет назначенных клиентов.</p>
              ) : (
                <div className="admin-coach-detail__chats-layout">
                  <ul className="admin-coach-detail__client-list">
                    {clients.map((client) => (
                      <li key={client.id}>
                        <button
                          type="button"
                          className={`admin-coach-detail__client-btn${
                            String(selectedClientId) === String(client.id) ? " is-active" : ""
                          }`}
                          onClick={() => setSelectedClientId(String(client.id))}
                        >
                          <strong>{client.displayName}</strong>
                          <span className="muted">
                            {client.messageCount} сообщ.
                            {client.lastMessageAt
                              ? `, ${formatWhen(client.lastMessageAt)}`
                              : ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="admin-coach-detail__thread">
                    {!selectedClientId ? (
                      <p className="muted">Выберите клиента слева.</p>
                    ) : chatLoading ? (
                      <p className="muted">Загрузка диалога…</p>
                    ) : chatItems.length === 0 ? (
                      <p className="muted">В этом диалоге пока нет сообщений.</p>
                    ) : (
                      chatItems.map((msg) => {
                        const fromCoach = String(msg.senderId) === String(coachId);
                        return (
                          <div
                            key={msg.id}
                            className={`coach-chat__bubble${fromCoach ? " is-mine" : ""}`}
                          >
                            <span className="admin-coach-detail__sender muted">
                              {msg.senderName}, {formatWhen(msg.createdAt)}
                            </span>
                            {msg.media ? <ChatMedia media={msg.media} messageId={msg.id} /> : null}
                            {msg.body ? <p>{msg.body}</p> : null}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
