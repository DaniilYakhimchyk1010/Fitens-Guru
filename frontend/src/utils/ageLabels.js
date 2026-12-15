/** Возраст в полных годах по дате рождения YYYY-MM-DD или Date. */
export function ageFromBirthDate(birthDate) {
  if (birthDate == null || birthDate === "") return null;
  let s = "";
  if (birthDate instanceof Date && !Number.isNaN(birthDate.getTime())) {
    const y = birthDate.getFullYear();
    const m = String(birthDate.getMonth() + 1).padStart(2, "0");
    const d = String(birthDate.getDate()).padStart(2, "0");
    s = `${y}-${m}-${d}`;
  } else {
    s = String(birthDate).trim().slice(0, 10);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, mo, d] = s.split("-").map(Number);
  const bd = new Date(y, mo - 1, d);
  if (Number.isNaN(bd.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - bd.getFullYear();
  const md = today.getMonth() - bd.getMonth();
  if (md < 0 || (md === 0 && today.getDate() < bd.getDate())) age -= 1;
  if (age < 0 || age > 130) return null;
  return age;
}

export function ruFullYearsLabel(age) {
  if (age == null || !Number.isFinite(age) || age < 0) return null;
  const n = age % 100;
  const n1 = age % 10;
  let word = "лет";
  if (n < 11 || n > 19) {
    if (n1 === 1) word = "год";
    else if (n1 >= 2 && n1 <= 4) word = "года";
  }
  return `${age} ${word}`;
}
