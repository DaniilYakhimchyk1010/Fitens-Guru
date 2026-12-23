import { useEffect, useState } from "react";
import { api } from "../api/client";

function todayYmd() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function nextHourHm() {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return `${String(d.getHours()).padStart(2, "0")}:00`;
}

function emptyDraft() {
  return {
    title: "",
    body: "",
    date: todayYmd(),
    startTime: nextHourHm(),
    durationMinutes: 60,
  };
}

export default function CoachNotesHub() {
  const [connected, setConnected] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [embedUrl, setEmbedUrl] = useState("");
  const [embedKey, setEmbedKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(emptyDraft);

  async function loadStatus() {
    try {
      setLoading(true);
      setError("");
      const status = await api.getGoogleCalendarStatus();
      setConfigured(Boolean(status?.configured));
      const isConnected = Boolean(status?.connected);
      setConnected(isConnected);
      setEmbedUrl(isConnected && status?.embedUrl ? String(status.embedUrl) : "");
      if (status?.warning) {
        setError(String(status.warning));
      }
    } catch (err) {
      setError(err.message);
      setConnected(false);
      setEmbedUrl("");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStatus();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    try {
      setSaving(true);
      setError("");
      await api.createGoogleCalendarEvent({
        title: draft.title,
        body: draft.body,
        date: draft.date,
        startTime: draft.startTime,
        durationMinutes: Number(draft.durationMinutes) || 60,
      });
      setDraft(emptyDraft());
      setEmbedKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    try {
      setError("");
      await api.disconnectGoogleCalendar();
      setConnected(false);
      setEmbedUrl("");
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <section className="coach-notes" aria-label="Заметки">
        <p className="muted">Загрузка…</p>
      </section>
    );
  }

  if (!configured) {
    return (
      <section className="coach-notes" aria-label="Заметки">
        <p className="muted">
          Заметки хранятся в Google Календаре, сейчас подключить его нельзя. Попробуйте позже.
        </p>
      </section>
    );
  }

  if (!connected) {
    return (
      <section className="coach-notes" aria-label="Заметки">
        {error ? (
          <div className="error-box" role="alert">
            {error}
          </div>
        ) : null}
        <div className="coach-notes__connect">
          <p className="muted">Заметки и встречи с клиентами хранятся в вашем Google Календаре.</p>
          <a className="google-oauth-btn" href={api.googleCalendarConnectUrl()}>
            Подключить Google Календарь
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="coach-notes" aria-label="Заметки">
      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}

      <div className="coach-notes__toolbar">
        <button type="button" onClick={handleDisconnect}>
          Отключить календарь
        </button>
      </div>

      {embedUrl ? (
        <div className="coach-notes__embed-wrap">
          <iframe
            key={embedKey}
            className="coach-notes__embed"
            title="Google Календарь"
            src={embedUrl}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      ) : (
        <p className="muted">Не удалось загрузить календарь. Отключите и подключите снова.</p>
      )}

      <div className="coach-notes__form-wrap">
        <form className="form coach-notes__form" onSubmit={handleCreate}>
          <label className="form-field">
            <span>Заголовок</span>
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="Например, тренировка с клиентом"
              maxLength={200}
            />
          </label>
          <div className="coach-notes__when-row">
            <label className="form-field">
              <span>Дата</span>
              <input
                type="date"
                required
                value={draft.date}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Время начала</span>
              <input
                type="time"
                required
                value={draft.startTime}
                onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
              />
            </label>
            <label className="form-field">
              <span>Длительность</span>
              <select
                value={draft.durationMinutes}
                onChange={(e) =>
                  setDraft({ ...draft, durationMinutes: Number(e.target.value) || 60 })
                }
              >
                <option value={30}>30 мин</option>
                <option value={45}>45 мин</option>
                <option value={60}>1 час</option>
                <option value={90}>1,5 часа</option>
                <option value={120}>2 часа</option>
              </select>
            </label>
          </div>
          <label className="form-field">
            <span>Текст</span>
            <textarea
              required
              rows={3}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              placeholder=""
            />
          </label>
          <button type="submit" disabled={saving}>
            {saving ? "Сохранение…" : "Добавить в календарь"}
          </button>
        </form>
      </div>
    </section>
  );
}
