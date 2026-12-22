import { formatMetricNum, formatShortDateRu } from "../../utils/userFormat";

export default function CoachClientMetrics({ metrics }) {
  return (
    <div id="app-section-metrics" className="list-wrap dashboard-section dashboard-section--metrics">
      {metrics.length === 0 ? <p className="muted">Замеров пока нет.</p> : null}
      <ul className="list">
        {metrics.map((metric) => (
          <li key={metric.id} className="metric-item">
            <div className="metric-head">
              <strong>{formatShortDateRu(metric.metric_date)}</strong>
            </div>
            <div className="metric-grid">
              {[
                ["Вес", metric.weight_kg, "кг"],
                ["Рост", metric.height_cm, "см"],
                ["ИМТ", metric.bmi, ""],
                ["Грудь", metric.chest_cm, "см"],
                ["Талия", metric.waist_cm, "см"],
                ["Бёдра", metric.hips_cm, "см"],
              ]
                .filter(([, value]) => value != null && value !== "")
                .map(([label, value, unit]) => (
                  <span key={label}>
                    {label}: {formatMetricNum(value, unit)}
                  </span>
                ))}
            </div>
            {metric.note ? <p className="muted">Комментарий: {metric.note}</p> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
