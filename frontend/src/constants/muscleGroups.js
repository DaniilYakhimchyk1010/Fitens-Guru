export const MUSCLE_GROUPS = [
  { value: "chest", label: "Грудь" },
  { value: "back", label: "Спина" },
  { value: "legs", label: "Ноги" },
  { value: "shoulders", label: "Плечи" },
  { value: "arms", label: "Руки" },
  { value: "core", label: "Пресс / кор" },
  { value: "glutes", label: "Ягодицы" },
  { value: "full_body", label: "Все тело" },
  { value: "cardio", label: "Кардио" },
  { value: "other", label: "Другое" },
];

export function muscleGroupLabel(code) {
  if (code == null || code === "") return "—";
  const found = MUSCLE_GROUPS.find((m) => m.value === String(code).toLowerCase());
  return found ? found.label : String(code);
}
