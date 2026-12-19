import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import { Button, EmptyState, Field, Sheet, SkeletonList, useUi } from "./ui";
import { formatLog } from "../utils/workoutLog";
import ShareAchievements from "./ShareAchievements";
import { DECIMAL_INPUT_PROPS, decimalOnly, formatNumber } from "../utils/intInput";

/**
 * Экран «Прогресс» клиента.
 * Тело: плитка на каждый замер — значение, изменение со старта, мини-график; «+» добавляет один замер.
 * Сила: рекорды и расчётный максимум по упражнениям, объём по неделям — из истории выполнения тренировок.
 */

const BODY_METRICS = [
  { key: "weight_kg", field: "weightKg", label: "Вес", unit: "кг" },
  { key: "waist_cm", field: "waistCm", label: "Талия", unit: "см" },
  { key: "chest_cm", field: "chestCm", label: "Грудь", unit: "см" },
  { key: "hips_cm", field: "hipsCm", label: "Бёдра", unit: "см" },
  { key: "height_cm", field: "heightCm", label: "Рост", unit: "см" },
];

const MUSCLE_LABELS = {
  chest: "Грудь",
  back: "Спина",
  legs: "Ноги",
  shoulders: "Плечи",
  arms: "Руки",
  core: "Пресс",
  cardio: "Кардио",
  full_body: "Всё тело",
};

const PERIODS = [
  { id: "1m", label: "1 мес", days: 31 },
  { id: "3m", label: "3 мес", days: 92 },
  { id: "6m", label: "6 мес", days: 183 },
  { id: "all", label: "Всё", days: null },
];

const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

function ymdOf(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function todayYmd() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shortDate(ymd) {
  const [, m, d] = String(ymd).split("-").map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : "";
}

const fmtNum = (v) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(v);

function signed(v, unit) {
  if (v == null || Number.isNaN(v)) return null;
  if (v === 0) return "без изменений";
  return `${v > 0 ? "+" : "−"}${fmtNum(Math.abs(v))}${unit ? ` ${unit}` : ""}`;
}

/** Ряд значений одного замера, по возрастанию даты; несколько записей за день — берём последнюю. */
function seriesOf(metrics, key) {
  const byDay = new Map();
  for (const m of metrics) {
    const raw = m[key];
    if (raw == null || raw === "") continue;
    const day = ymdOf(m.metric_date || m.created_at);
    if (!byDay.has(day)) byDay.set(day, Number(raw));
  }
  return [...byDay.entries()]
    .map(([date, value]) => ({ date, value }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

function filterPeriod(points, periodId) {
  const period = PERIODS.find((p) => p.id === periodId);
  if (!period?.days || points.length === 0) return points;
  const from = new Date(Date.now() - period.days * 86400000);
  const fromYmd = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}-${String(from.getDate()).padStart(2, "0")}`;
  return points.filter((p) => p.date >= fromYmd);
}

function Sparkline({ values, tone = "muted" }) {
  if (values.length < 2) return <span className="progress-spark progress-spark--empty" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${22 - ((v - min) / span) * 20}`)
    .join(" ");
  return (
    <svg className={`progress-spark progress-spark--${tone}`} viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Линейный график для шторки: значения по датам, подписи мин/макс и крайних дат. */
function LineChart({ points, unit, label }) {
  if (points.length === 0) return <p className="muted">За этот период записей нет.</p>;
  const W = 320;
  const H = 150;
  const pad = { l: 8, r: 8, t: 14, b: 22 };
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i) => (points.length === 1 ? W / 2 : pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r));
  const y = (v) => pad.t + (1 - (v - min) / span) * (H - pad.t - pad.b);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  return (
    <figure className="progress-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: от ${fmtNum(min)} до ${fmtNum(max)} ${unit}`}>
        <line className="progress-chart__grid" x1={pad.l} x2={W - pad.r} y1={y(max)} y2={y(max)} />
        <line className="progress-chart__grid" x1={pad.l} x2={W - pad.r} y1={y(min)} y2={y(min)} />
        <polyline className="progress-chart__line" points={line} />
        {points.map((p, i) => (
          <circle
            key={p.date + i}
            className={i === points.length - 1 ? "progress-chart__dot is-last" : "progress-chart__dot"}
            cx={x(i)}
            cy={y(p.value)}
            r={i === points.length - 1 ? 4 : 2.5}
          />
        ))}
        <text className="progress-chart__label" x={W - pad.r} y={y(max) - 4} textAnchor="end">
          {fmtNum(max)} {unit}
        </text>
        {max !== min ? (
          <text className="progress-chart__label" x={W - pad.r} y={y(min) + 12} textAnchor="end">
            {fmtNum(min)} {unit}
          </text>
        ) : null}
        <text className="progress-chart__label" x={pad.l} y={H - 4}>
          {shortDate(points[0].date)}
        </text>
        {points.length > 1 ? (
          <text className="progress-chart__label" x={W - pad.r} y={H - 4} textAnchor="end">
            {shortDate(points[points.length - 1].date)}
          </text>
        ) : null}
      </svg>
    </figure>
  );
}

function PeriodChips({ value, onChange }) {
  return (
    <div className="progress-periods" role="radiogroup" aria-label="Период">
      {PERIODS.map((p) => (
        <button
          key={p.id}
          type="button"
          role="radio"
          aria-checked={value === p.id}
          className={`ui-raw progress-periods__chip${value === p.id ? " is-on" : ""}`}
          onClick={() => onChange(p.id)}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}

/* ——— Тело ——— */

function BodySection({ metrics, onMetricAdded }) {
  const { toast } = useUi();
  const [openKey, setOpenKey] = useState(null);
  const [addKey, setAddKey] = useState(null);
  const [period, setPeriod] = useState("3m");
  const [draft, setDraft] = useState({ value: "", date: todayYmd() });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const series = useMemo(
    () => Object.fromEntries(BODY_METRICS.map((m) => [m.key, seriesOf(metrics, m.key)])),
    [metrics]
  );
  const filled = BODY_METRICS.filter((m) => series[m.key].length > 0);
  const empty = BODY_METRICS.filter((m) => series[m.key].length === 0);
  const opened = BODY_METRICS.find((m) => m.key === openKey);
  const adding = BODY_METRICS.find((m) => m.key === addKey);

  function startAdd(key) {
    setDraft({ value: "", date: todayYmd() });
    setError("");
    setAddKey(key);
  }

  async function save(e) {
    e.preventDefault();
    if (!draft.value) {
      setError("Введите значение");
      return;
    }
    setSaving(true);
    try {
      await api.createMetric({ [adding.field]: Number(draft.value), metricDate: draft.date || null });
      setAddKey(null);
      toast(`${adding.label}: ${formatNumber(draft.value)} ${adding.unit}`);
      await onMetricAdded?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="progress-section" aria-labelledby="progress-body-title">
      <div className="progress-section__head">
        <h2 id="progress-body-title" className="progress-section__title">Тело</h2>
      </div>
      <div className="progress-tiles">
        {filled.map((m) => {
          const pts = series[m.key];
          const last = pts[pts.length - 1];
          const change = pts.length > 1 ? last.value - pts[0].value : null;
          return (
            <div key={m.key} className="progress-tile">
              <button
                type="button"
                className="ui-raw progress-tile__main"
                onClick={() => setOpenKey(m.key)}
                aria-label={`${m.label}: ${fmtNum(last.value)} ${m.unit}, открыть график`}
              >
                <span className="progress-tile__label">{m.label}</span>
                <span className="progress-tile__value">
                  {fmtNum(last.value)} <small>{m.unit}</small>
                </span>
                <span className="progress-tile__change">
                  {change ? `${signed(change, m.unit)} с ${shortDate(pts[0].date)}` : shortDate(last.date)}
                </span>
                {change ? <Sparkline values={pts.slice(-12).map((p) => p.value)} /> : null}
              </button>
              <Button variant="icon" className="progress-tile__add" aria-label={`Добавить замер: ${m.label}`} onClick={() => startAdd(m.key)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </Button>
            </div>
          );
        })}
      </div>
      {empty.length > 0 ? (
        <div className="progress-empty">
          <p className="muted">{filled.length ? "Ещё можно записывать" : "Запишите первый замер, чтобы видеть изменения"}</p>
          <div className="progress-empty__list">
            {empty.map((m) => (
              <Button key={m.key} variant="secondary" size="sm" onClick={() => startAdd(m.key)}>
                {m.label}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <Sheet open={Boolean(opened)} onClose={() => setOpenKey(null)} title={opened?.label || ""}>
        {opened ? (
          <div className="progress-detail">
            <PeriodChips value={period} onChange={setPeriod} />
            <LineChart points={filterPeriod(series[opened.key], period)} unit={opened.unit} label={opened.label} />
            <ul className="progress-history">
              {[...series[opened.key]].reverse().slice(0, 20).map((p, i, arr) => {
                const prev = arr[i + 1];
                return (
                  <li key={p.date}>
                    <span>{shortDate(p.date)}</span>
                    <span>
                      {fmtNum(p.value)} {opened.unit}
                      {prev ? <span className="muted"> ({signed(p.value - prev.value, "")})</span> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
            <Button variant="primary" block onClick={() => { setOpenKey(null); startAdd(opened.key); }}>
              Добавить замер
            </Button>
          </div>
        ) : null}
      </Sheet>

      <Sheet
        open={Boolean(adding)}
        onClose={() => setAddKey(null)}
        title={adding ? `${adding.label}, ${adding.unit}` : ""}
        footer={null}
      >
        {adding ? (
          <form className="progress-add" onSubmit={save}>
            <Field label={`${adding.label}, ${adding.unit}`} error={error}>
              <input
                {...DECIMAL_INPUT_PROPS}
                autoFocus
                value={draft.value.replace(".", ",")}
                onChange={(e) => {
                  setError("");
                  setDraft({ ...draft, value: decimalOnly(e.target.value) });
                }}
              />
            </Field>
            <Field label="Дата замера">
              <input type="date" max={todayYmd()} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Button type="submit" variant="primary" block loading={saving} loadingText="Сохранение…">
              Сохранить
            </Button>
          </form>
        ) : null}
      </Sheet>
    </section>
  );
}

/* ——— Сила ——— */

function exerciseScoreLabel(ex, s) {
  if (!s) return "—";
  if (ex.metric === "e1rm") return `${fmtNum(s.e1rm)} кг`;
  return `${s.totalReps} повт.`;
}

function sessionLine(s) {
  if (s.details) return formatLog(s);
  const work = s.reps ? `${s.sets} × ${s.reps}` : `${s.sets} подх.`;
  return s.weight ? `${work}, ${formatNumber(s.weight)} кг` : `${work}, вес тела`;
}

function StrengthSection({ clientScope, shareName }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [openKey, setOpenKey] = useState(null);
  const [period, setPeriod] = useState("all");
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getStrengthProgress(clientScope)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [clientScope]);

  const opened = data?.exercises.find((e) => e.key === openKey);
  const peakVolume = Math.max(1, ...(data?.weeks || []).map((w) => w.volume));
  const volumeDelta =
    data && data.summary.volumePrevWeek > 0
      ? Math.round(((data.summary.volumeThisWeek - data.summary.volumePrevWeek) / data.summary.volumePrevWeek) * 100)
      : null;

  return (
    <section className="progress-section" aria-labelledby="progress-strength-title">
      <div className="progress-section__head progress-section__head--action">
        <h2 id="progress-strength-title" className="progress-section__title">Сила</h2>
        {data?.exercises.length > 0 ? (
          <Button variant="secondary" size="sm" onClick={() => setSharing(true)}>
            Поделиться
          </Button>
        ) : null}
      </div>
      <ShareAchievements open={sharing} onClose={() => setSharing(false)} data={data} name={shareName} />

      {error ? <p className="muted">Не удалось загрузить силовой прогресс. {error}</p> : null}
      {!data && !error ? <SkeletonList rows={3} avatar={false} /> : null}

      {data && data.exercises.length === 0 ? (
        <EmptyState
          title="Пока нет выполненных упражнений"
          text="Отметьте упражнение с весом и повторами, и здесь появится ваш прогресс."
        />
      ) : null}

      {data && data.exercises.length > 0 ? (
        <>
          <div className="progress-stats">
            <div className="progress-stat">
              <span className="progress-stat__label">Тренировок на неделе</span>
              <span className="progress-stat__value">{data.summary.workoutsThisWeek}</span>
            </div>
            <div className="progress-stat">
              <span className="progress-stat__label">Объём недели</span>
              <span className="progress-stat__value">
                {fmtNum(Math.round(data.summary.volumeThisWeek))} <small>кг</small>
              </span>
              {volumeDelta != null ? (
                <span className={`progress-stat__hint${volumeDelta > 0 ? " is-up" : ""}`}>
                  {`${volumeDelta > 0 ? "+" : ""}${volumeDelta}% к прошлой`}
                </span>
              ) : null}
            </div>
            {data.summary.recordsLast30 > 0 ? (
              <div className="progress-stat">
                <span className="progress-stat__label">Рекордов за 30 дней</span>
                <span className="progress-stat__value">{data.summary.recordsLast30}</span>
              </div>
            ) : null}
          </div>

          <figure className="progress-volume" aria-label="Объём по неделям">
            <figcaption className="progress-volume__title">Объём по неделям, кг</figcaption>
            <div className="progress-volume__bars">
              {data.weeks.map((w, i) => (
                <div key={w.weekStart} className="progress-volume__col" title={`${shortDate(w.weekStart)}: ${fmtNum(w.volume)} кг, тренировок ${w.workouts}`}>
                  <span
                    className={`progress-volume__bar${i === data.weeks.length - 1 ? " is-current" : ""}`}
                    style={{ height: `${Math.max(w.volume > 0 ? 4 : 0, (w.volume / peakVolume) * 100)}%` }}
                  />
                  <span className="progress-volume__label">{shortDate(w.weekStart)}</span>
                </div>
              ))}
            </div>
          </figure>

          {data.muscles.length > 0 ? (
            <div className="progress-muscles" aria-label="Подходы по мышцам за 30 дней">
              <p className="progress-volume__title">Подходы по мышцам за 30 дней</p>
              {data.muscles.map((m) => (
                <div key={m.group} className="progress-muscles__row">
                  <span>{MUSCLE_LABELS[m.group] || m.group}</span>
                  <span className="progress-muscles__track">
                    <span style={{ width: `${(m.sets / data.muscles[0].sets) * 100}%` }} />
                  </span>
                  <span className="muted">{m.sets}</span>
                </div>
              ))}
            </div>
          ) : null}

          <ul className="progress-exercises">
            {data.exercises.map((ex) => (
              <li key={ex.key}>
                <button type="button" className="ui-raw progress-exercise" onClick={() => setOpenKey(ex.key)}>
                  <span className="progress-exercise__body">
                    <span className="progress-exercise__name">
                      {ex.name}
                      {ex.lastIsRecord ? <span className="progress-badge">Рекорд</span> : null}
                    </span>
                    <span className="muted progress-exercise__meta">
                      Последняя: {sessionLine(ex.last)}, {shortDate(ex.last.date)}
                    </span>
                  </span>
                  <span className="progress-exercise__score">
                    <span className="progress-exercise__best">{exerciseScoreLabel(ex, ex.best)}</span>
                    <span className="muted">{ex.metric === "e1rm" ? "макс. на 1 повтор" : "лучшая тренировка"}</span>
                    {ex.changePct ? (
                      <span className={ex.changePct > 0 ? "progress-exercise__up" : "muted"}>
                        {ex.changePct > 0 ? "+" : ""}
                        {ex.changePct}%
                      </span>
                    ) : null}
                  </span>
                  <Sparkline values={ex.sessions.slice(-12).map((s) => (ex.metric === "e1rm" ? s.e1rm || 0 : s.totalReps))} tone="accent" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <Sheet open={Boolean(opened)} onClose={() => setOpenKey(null)} title={opened?.name || ""}>
        {opened ? (
          <div className="progress-detail">
            <div className="progress-stats progress-stats--compact">
              <div className="progress-stat">
                <span className="progress-stat__label">{opened.metric === "e1rm" ? "Макс. на 1 повтор" : "Лучшая тренировка"}</span>
                <span className="progress-stat__value">{exerciseScoreLabel(opened, opened.best)}</span>
                <span className="progress-stat__hint">{shortDate(opened.best?.date)}</span>
              </div>
              {opened.bestWeight ? (
                <div className="progress-stat">
                  <span className="progress-stat__label">Лучший вес</span>
                  <span className="progress-stat__value">
                    {formatNumber(opened.bestWeight)} <small>кг</small>
                  </span>
                  <span className="progress-stat__hint">в рабочем подходе</span>
                </div>
              ) : null}
            </div>
            <PeriodChips value={period} onChange={setPeriod} />
            <LineChart
              points={filterPeriod(
                opened.sessions.map((s) => ({ date: s.date, value: opened.metric === "e1rm" ? s.e1rm || 0 : s.totalReps })),
                period
              )}
              unit={opened.metric === "e1rm" ? "кг" : "повт."}
              label={opened.name}
            />
            <ul className="progress-history">
              {[...opened.sessions].reverse().map((s) => (
                <li key={s.date}>
                  <span>{shortDate(s.date)}</span>
                  <span>{sessionLine(s)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Sheet>
    </section>
  );
}

export default function ProgressHub({ metrics = [], onMetricAdded, clientScope, shareName = "" }) {
  return (
    <div className="progress-hub">
      <BodySection metrics={metrics} onMetricAdded={onMetricAdded} />
      <StrengthSection clientScope={clientScope} shareName={shareName} />
    </div>
  );
}
