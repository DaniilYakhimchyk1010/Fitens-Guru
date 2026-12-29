export const METRIC_FIELDS = [
  ["Вес", "weight", "кг"],
  ["Рост", "height", "см"],
  ["ИМТ", "bmi", ""],
  ["Грудь", "chest", "см"],
  ["Талия", "waist", "см"],
  ["Бёдра", "hips", "см"],
];

/** Последнее непустое значение замера: вес, рост и обхваты записывают по отдельности. */
export function latestMetricOf(metrics, field) {
  return (metrics || []).find((m) => m[field] != null && m[field] !== "") || null;
}
