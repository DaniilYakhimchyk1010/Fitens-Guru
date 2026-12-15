export const LOAD_TYPES = [
  { value: "weighted", label: "Со свободным весом" },
  { value: "bodyweight", label: "Вес тела" },
  { value: "cardio", label: "Кардио / время" },
];

export function loadTypeLabel(code) {
  const found = LOAD_TYPES.find((x) => x.value === String(code || "").toLowerCase());
  return found ? found.label : "Со свободным весом";
}

/** Можно ли задавать внешний вес (кг) для упражнения. */
export function exerciseAllowsExternalWeight(exercise) {
  if (!exercise) return true;
  const loadType = String(exercise.load_type || "").toLowerCase();
  if (loadType === "bodyweight" || loadType === "cardio") return false;
  if (loadType === "weighted") return true;
  // Старые записи без load_type
  if (String(exercise.muscle_group || "").toLowerCase() === "cardio") return false;
  return true;
}
