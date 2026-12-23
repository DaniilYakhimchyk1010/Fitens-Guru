export const METRIC_FIELDS = [
  ["Вес", "weight_kg", "кг"],
  ["Рост", "height_cm", "см"],
  ["ИМТ", "bmi", ""],
  ["Грудь", "chest_cm", "см"],
  ["Талия", "waist_cm", "см"],
  ["Бёдра", "hips_cm", "см"],
];

/** Последнее непустое значение замера: вес, рост и обхваты записывают по отдельности. */
export function latestMetricOf(metrics, field) {
  return (metrics || []).find((m) => m[field] != null && m[field] !== "") || null;
}
