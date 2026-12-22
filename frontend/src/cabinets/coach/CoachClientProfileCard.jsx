import { countLabel } from "../../components/marketplace/format";
import { ageFromBirthDate } from "../../utils/ageLabels";
import { genderLabelRu } from "../../utils/genderLabel";
import { formatFullName, formatMetricNum, formatShortDateRu } from "../../utils/userFormat";

const WEEKDAYS = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];

/** Последнее непустое значение замера: вес, рост и обхваты записывают по отдельности. */
function latestMetricOf(metrics, field) {
  return (metrics || []).find((m) => m[field] != null && m[field] !== "") || null;
}

export default function CoachClientProfileCard({
  client,
  metrics = [],
  trainingDays = [],
  programs = [],
  workoutTodos = [],
}) {
  if (!client) return null;
  const fullName = formatFullName(client);
  const displayName = fullName || client.email || "Клиент";
  const age = ageFromBirthDate(client.birth_date);
  const latestMetric = Array.isArray(metrics) && metrics.length > 0 ? metrics[0] : null;
  // Замеры загружаются при открытии клиента и свежее списка клиентов.
  const height = latestMetricOf(metrics, "height_cm")?.height_cm ?? client.height_cm;
  const weight = latestMetricOf(metrics, "weight_kg")?.weight_kg ?? client.weight_kg;
  const bodyFat =
    client.body_fat_pct != null
      ? client.body_fat_pct
      : latestMetric?.body_fat_pct != null
        ? latestMetric.body_fat_pct
        : null;
  const trainingDayLabels = (trainingDays || [])
    .map((day) => WEEKDAYS[Number(day.weekday_code) - 1] || `День ${day.weekday_code}`)
    .filter(Boolean);
  const pendingTodos = (workoutTodos || []).filter((t) => !t.is_completed).length;
  const doneTodos = (workoutTodos || []).filter((t) => t.is_completed).length;
  const totalTodos = doneTodos + pendingTodos;
  const inactive = client.is_active === false;
  const birthLine =
    client.birth_date != null && String(client.birth_date).trim() !== ""
      ? `${formatShortDateRu(client.birth_date)}${age != null ? `, ${age} лет` : ""}`
      : "—";
  const bodyLine = [
    height != null ? formatMetricNum(height, "см") : null,
    weight != null ? formatMetricNum(weight, "кг") : null,
    bodyFat != null ? formatMetricNum(bodyFat, "% жира") : null,
  ]
    .filter(Boolean)
    .join(", ");
  const hasContext =
    Boolean(client.training_goal) ||
    Boolean(client.health_constraints) ||
    Boolean(client.profile_notes);

  const profileRows = [
    { label: "Пол", value: genderLabelRu(client.gender) },
    { label: "Возраст", value: birthLine },
    { label: "Параметры", value: bodyLine || "—" },
    { label: "Телефон", value: client.phone ? String(client.phone) : "—" },
    {
      label: "С вами с",
      value: formatShortDateRu(client.assigned_at),
    },
  ];

  const latestRows = [
    ["Вес", "weight_kg", "кг"],
    ["Рост", "height_cm", "см"],
    ["ИМТ", "bmi", ""],
    ["Грудь", "chest_cm", "см"],
    ["Талия", "waist_cm", "см"],
    ["Бёдра", "hips_cm", "см"],
  ].flatMap(([label, field, unit]) => {
    const metric = latestMetricOf(metrics, field);
    return metric
      ? [{ label, value: formatMetricNum(metric[field], unit), date: formatShortDateRu(metric.metric_date) }]
      : [];
  });

  return (
    <article className="list-wrap coach-client-profile" aria-label={`Клиент ${displayName}`}>
      <header className="coach-client-profile__head">
        <h3 className="coach-client-profile__name">{displayName}</h3>
        <p className="coach-client-profile__meta">
          {fullName ? <span>{client.email}</span> : null}
          <span className={inactive ? "is-warn" : "is-ok"}>
            {inactive ? "Неактивен" : "Активен"}
          </span>
        </p>
      </header>

      <section className="coach-client-profile__section" aria-labelledby="ccp-profile">
        <h4 id="ccp-profile" className="coach-client-profile__section-title">
          Профиль
        </h4>
        <dl className="coach-client-profile__rows">
          {profileRows.map((row) => (
            <div key={row.label} className="coach-client-profile__row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {hasContext ? (
        <section className="coach-client-profile__section" aria-labelledby="ccp-context">
          <h4 id="ccp-context" className="coach-client-profile__section-title">
            О клиенте
          </h4>
          <div className="coach-client-profile__prose">
            {client.training_goal ? (
              <p>
                <span>Цель</span>
                {client.training_goal}
              </p>
            ) : null}
            {client.health_constraints ? (
              <p>
                <span>Ограничения</span>
                {client.health_constraints}
              </p>
            ) : null}
            {client.profile_notes ? (
              <p>
                <span>Заметки</span>
                {client.profile_notes}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="coach-client-profile__section" aria-labelledby="ccp-work">
        <h4 id="ccp-work" className="coach-client-profile__section-title">
          Тренировки
        </h4>
        <p className="coach-client-profile__summary">
          <span>
            {trainingDayLabels.length > 0
              ? trainingDayLabels.join(", ")
              : "Дни тренировок не заданы"}
          </span>
          {programs?.length ? <span>{countLabel(programs.length, "программа", "программы", "программ")}</span> : null}
          {totalTodos ? (
            <span>
              Выполнено упражнений: {doneTodos} из {totalTodos}
            </span>
          ) : null}
          {metrics?.length ? <span>{countLabel(metrics.length, "замер", "замера", "замеров")}</span> : null}
        </p>
      </section>

      {latestMetric && latestRows.length > 0 ? (
        <section className="coach-client-profile__section" aria-labelledby="ccp-metric">
          <h4 id="ccp-metric" className="coach-client-profile__section-title">
            Последние замеры
          </h4>
          <dl className="coach-client-profile__rows coach-client-profile__rows--compact">
            {latestRows.map((row) => (
              <div key={row.label} className="coach-client-profile__row">
                <dt>{row.label}</dt>
                <dd>
                  {row.value}
                  <span className="muted">, {row.date}</span>
                </dd>
              </div>
            ))}
          </dl>
          {latestMetric.note ? (
            <p className="coach-client-profile__note muted">{latestMetric.note}</p>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}
