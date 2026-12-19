export function genderLabelRu(gender) {
  const g = String(gender || "").toLowerCase();
  if (g === "male") return "Мужской";
  if (g === "female") return "Женский";
  if (g === "other") return "Другое";
  return "—";
}
