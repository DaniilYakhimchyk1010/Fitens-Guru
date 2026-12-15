import ChatMedia from "./chat/ChatMedia";
import { useEffect, useState } from "react";
import { api } from "../api/client";
import { ageFromBirthDate, ruFullYearsLabel } from "../utils/ageLabels";

const WEEKDAY_LABELS = {
  1: "Понедельник",
  2: "Вторник",
  3: "Среда",
  4: "Четверг",
  5: "Пятница",
  6: "Суббота",
  7: "Воскресенье",
};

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

function formatShortDate(value) {
  if (value == null || value === "") return "—";
  const s = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [y, mo, d] = s.split("-");
  return `${d}.${mo}.${y}`;
}

function genderLabelRu(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "male") return "Мужской";
  if (g === "female") return "Женский";
  if (g === "other") return "Другое";
  return "—";
}

function formatMoney(cents, currency = "usd") {
  if (cents == null) return "—";
  const n = Number(cents) / 100;
  if (!Number.isFinite(n)) return "—";
  try {
    return new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency: String(currency || "usd").toUpperCase(),
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${n} ${currency}`;
  }
}

function Fact({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value != null && value !== "" ? value : "—"}</dd>
    </div>
  );
}

export default function AdminClientDetailModal({ open, clientId, onClose }) {
  const [tab, setTab] = useState("profile");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [overview, setOverview] = useState(null);
  const [metrics, setMetrics] = useState([]);
  const [trainingDays, setTrainingDays] = useState([]);
  const [todos, setTodos] = useState([]);
  const [chatItems, setChatItems] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [sectionLoading, setSectionLoading] = useState(false);

  useEffect(() => {
    if (!open || !clientId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        setTab("profile");
        setOverview(null);
        setMetrics([]);
        setTrainingDays([]);
        setTodos([]);
        setChatItems([]);
        const data = await api.getAdminClientOverview(clientId);
        if (!cancelled) setOverview(data);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Не удалось загрузить данные клиента");
          setOverview(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, clientId]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !clientId) return undefined;
    if (tab !== "workouts" && tab !== "metrics" && tab !== "schedule") {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        setSectionLoading(true);
        setError("");
        const scope = Number(clientId);
        if (tab === "metrics") {
          const rows = await api.getMetrics(scope);
          if (!cancelled) setMetrics(Array.isArray(rows) ? rows : []);
        } else if (tab === "schedule") {
          const rows = await api.getTrainingDays(scope);
          if (!cancelled) setTrainingDays(Array.isArray(rows) ? rows : []);
        } else if (tab === "workouts") {
          const rows = await api.getWorkoutTodos(scope);
          if (!cancelled) setTodos(Array.isArray(rows) ? rows : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Не удалось загрузить раздел");
        }
      } finally {
        if (!cancelled) setSectionLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, clientId, tab]);

  useEffect(() => {
    if (!open || !clientId || tab !== "chat") {
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        setChatLoading(true);
        setError("");
        const data = await api.getAdminClientChat(clientId);
        if (!cancelled) setChatItems(Array.isArray(data?.items) ? data.items : []);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Не удалось загрузить переписку");
          setChatItems([]);
        }
      } finally {
        if (!cancelled) setChatLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, clientId, tab]);

  if (!open) return null;

  const client = overview?.client || null;
  const coach = overview?.coach || null;
  const access = overview?.access || null;
  const payments = overview?.payments || [];
  const age = client ? ageFromBirthDate(client.birthDate) : null;
  const ageLabel = ruFullYearsLabel(age);
  const title = client?.displayName || "Клиент";

  return (
    <div className="settings-modal-root" role="presentation">
      <div
        className="settings-modal-backdrop"
        role="presentation"
        onClick={onClose}
      />
      <div
        className="settings-modal-dialog card settings-modal-dialog--admin-client"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-client-detail-title"
      >
        <div className="settings-modal-head">
          <h2 id="admin-client-detail-title">{title}</h2>
          <button
            type="button"
            className="settings-modal-close"
            aria-label="Закрыть"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="settings-modal-body admin-client-detail">
          <div
            className="admin-coach-detail__tabs admin-client-detail__tabs"
            role="tablist"
            aria-label="Разделы карточки клиента"
          >
            {[
              { id: "profile", label: "Профиль" },
              { id: "payments", label: "Оплаты" },
              { id: "workouts", label: "Тренировки" },
              { id: "metrics", label: "Показатели" },
              { id: "schedule", label: "График" },
              { id: "chat", label: "Переписка" },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`admin-coach-detail__tab${
                  tab === item.id ? " is-active" : ""
                }`}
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

          {!loading && client && tab === "profile" ? (
            <section aria-label="Профиль клиента">
              <div className="admin-user-detail__profile">
                <div className="admin-user-detail__photo">
                  {client.photoUrl ? (
                    <img src={client.photoUrl} alt="" />
                  ) : (
                    <span aria-hidden="true">
                      {(client.firstName || client.displayName || "?").slice(0, 1)}
                    </span>
                  )}
                </div>
                <dl className="admin-user-detail__facts">
                  <Fact label="Имя" value={client.displayName} />
                  <Fact label="Email" value={client.email} />
                  <Fact
                    label="Дата рождения"
                    value={
                      formatShortDate(client.birthDate) +
                      (ageLabel ? `, ${ageLabel}` : "")
                    }
                  />
                  <Fact label="Пол" value={genderLabelRu(client.gender)} />
                  <Fact label="Телефон" value={client.phone} />
                  <Fact
                    label="Тренер"
                    value={
                      coach
                        ? `${coach.displayName}${
                            coach.email ? `, ${coach.email}` : ""
                          }`
                        : "Не назначен"
                    }
                  />
                  <Fact label="Цель тренировок" value={client.trainingGoal} />
                  <Fact
                    label="Рост / вес"
                    value={
                      [
                        client.heightCm != null ? `${client.heightCm} см` : null,
                        client.weightKg != null ? `${client.weightKg} кг` : null,
                      ]
                        .filter(Boolean)
                        .join(", ") || null
                    }
                  />
                  <Fact
                    label="Жир %"
                    value={
                      client.bodyFatPct != null ? `${client.bodyFatPct}` : null
                    }
                  />
                  <Fact
                    label="Ограничения по здоровью"
                    value={client.healthConstraints}
                  />
                  <Fact label="Заметки профиля" value={client.profileNotes} />
                  <Fact
                    label="Регистрация"
                    value={formatWhen(client.createdAt)}
                  />
                </dl>
              </div>
            </section>
          ) : null}

          {!loading && tab === "payments" ? (
            <section aria-label="Оплаты клиента">
              <dl className="admin-user-detail__facts admin-client-detail__sub-facts">
                <Fact label="Тренер" value={access?.hasCoach ? "Есть, сотрудничество активно" : "Нет"} />
                <Fact label="Чат с тренером" value={access?.chat ? "Входит в тариф" : "Нет"} />
                <Fact label="Питание" value={access?.nutrition ? "Входит в тариф" : "Нет"} />
              </dl>
              <h3 className="admin-panel-section-title">Оплаты тренеру</h3>
              {payments.length === 0 ? (
                <p className="muted">Оплат пока нет.</p>
              ) : (
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Дата</th>
                        <th>Тариф</th>
                        <th>Сумма</th>
                        <th>Статус</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td>{formatWhen(p.createdAt)}</td>
                          <td>{p.productName || p.productCode}</td>
                          <td>{formatMoney(p.amountCents, p.currency)}</td>
                          <td>{p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}

          {!loading && tab === "workouts" ? (
            <section aria-label="Тренировки клиента">
              {sectionLoading ? <p className="muted">Загрузка…</p> : null}
              {!sectionLoading && todos.length === 0 ? (
                <p className="muted">Нет заданий и тренировок.</p>
              ) : null}
              {!sectionLoading && todos.length > 0 ? (
                <ul className="admin-client-detail__list">
                  {todos.map((todo) => (
                    <li key={todo.id}>
                      <div className="admin-client-detail__list-head">
                        <strong>
                          {todo.title || todo.exercise_name || "Упражнение"}
                        </strong>
                        <span className="muted">
                          {todo.status || "—"}
                          {todo.planned_weekday
                            ? `, ${
                                WEEKDAY_LABELS[Number(todo.planned_weekday)] ||
                                todo.planned_weekday
                              }`
                            : ""}
                        </span>
                      </div>
                      {todo.coach_comment ? (
                        <p className="muted">Комментарий тренера: {todo.coach_comment}</p>
                      ) : null}
                      <p className="muted">
                        {[
                          todo.plan_sets != null ? `${todo.plan_sets} подх.` : null,
                          todo.plan_reps != null ? `${todo.plan_reps} повт.` : null,
                          todo.plan_weight_kg != null
                            ? `${todo.plan_weight_kg} кг`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(", ") || "Без плана"}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {!loading && tab === "metrics" ? (
            <section aria-label="Показатели клиента">
              {sectionLoading ? <p className="muted">Загрузка…</p> : null}
              {!sectionLoading && metrics.length === 0 ? (
                <p className="muted">Показателей пока нет.</p>
              ) : null}
              {!sectionLoading && metrics.length > 0 ? (
                <div className="history-table-wrap">
                  <table className="history-table">
                    <thead>
                      <tr>
                        <th>Дата</th>
                        <th>Вес</th>
                        <th>Рост</th>
                        <th>Грудь</th>
                        <th>Талия</th>
                        <th>Бёдра</th>
                        <th>ИМТ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metrics.map((m) => (
                        <tr key={m.id}>
                          <td>{formatShortDate(m.metric_date)}</td>
                          <td>{m.weight_kg ?? "—"}</td>
                          <td>{m.height_cm ?? "—"}</td>
                          <td>{m.chest_cm ?? "—"}</td>
                          <td>{m.waist_cm ?? "—"}</td>
                          <td>{m.hips_cm ?? "—"}</td>
                          <td>{m.bmi ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : null}

          {!loading && tab === "schedule" ? (
            <section aria-label="График тренировок">
              {sectionLoading ? <p className="muted">Загрузка…</p> : null}
              {!sectionLoading && trainingDays.length === 0 ? (
                <p className="muted">График тренировок не задан.</p>
              ) : null}
              {!sectionLoading && trainingDays.length > 0 ? (
                <ul className="admin-client-detail__schedule">
                  {trainingDays
                    .slice()
                    .sort(
                      (a, b) =>
                        Number(a.weekday_code) - Number(b.weekday_code)
                    )
                    .map((day) => (
                      <li key={day.id || day.weekday_code}>
                        <strong>
                          {WEEKDAY_LABELS[Number(day.weekday_code)] ||
                            `День ${day.weekday_code}`}
                        </strong>
                        {day.training_day ? (
                          <span className="muted">
                            {", "}
                            {formatShortDate(day.training_day)}
                          </span>
                        ) : null}
                      </li>
                    ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {!loading && tab === "chat" ? (
            <section aria-label="Переписка с тренером">
              {!coach ? (
                <p className="muted">Тренер не назначен — переписки нет.</p>
              ) : null}
              {coach && chatLoading ? <p className="muted">Загрузка…</p> : null}
              {coach && !chatLoading && chatItems.length === 0 ? (
                <p className="muted">Сообщений пока нет.</p>
              ) : null}
              {coach && !chatLoading && chatItems.length > 0 ? (
                <div className="admin-coach-detail__thread admin-client-detail__thread">
                  {chatItems.map((msg) => (
                    <div key={msg.id} className="coach-chat__bubble">
                      <div className="admin-coach-detail__sender">
                        <strong>{msg.senderName}</strong>
                        <span className="muted">{formatWhen(msg.createdAt)}</span>
                      </div>
                      {msg.media ? <ChatMedia media={msg.media} messageId={msg.id} /> : null}
                      {msg.body ? <p>{msg.body}</p> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
