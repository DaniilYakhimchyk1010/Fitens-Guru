import { EmptyState } from "../../../components/ui";
import { formatMetricNum, formatShortDateRu } from "../../../utils/userFormat";
import { METRIC_FIELDS } from "../clientMetrics";

/** История замеров на телефоне: запись — карточка с значениями в три колонки. */
export default function ClientMetricsList({ metrics }) {
  if (!metrics.length) return <EmptyState title="Замеров пока нет" text="Они появятся, когда клиент добавит первый замер." />;
  return (
    <ul className="cm-list">
      {metrics.map((metric) => (
        <li key={metric.id} className="cm-card">
          <h2>{formatShortDateRu(metric.metric_date)}</h2>
          <dl className="cm-values">
            {METRIC_FIELDS.filter(([, field]) => metric[field] != null && metric[field] !== "").map(([label, field, unit]) => (
              <div key={field}>
                <dt>{label}</dt>
                <dd>{formatMetricNum(metric[field], unit)}</dd>
              </div>
            ))}
          </dl>
          {metric.note ? <p className="cm-note">{metric.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}
