/** Утилиты для даты рождения и полных лет на заданную календарную дату (YYYY-MM-DD). */

function isoDateParts(iso) {
  const s = String(iso || "").trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, mo, d };
}

function compareParts(a, b) {
  if (a.y !== b.y) return a.y - b.y;
  if (a.mo !== b.mo) return a.mo - b.mo;
  return a.d - b.d;
}

function fullYearsBetween(birthIso, referenceIso) {
  const b = isoDateParts(birthIso);
  const r = isoDateParts(referenceIso);
  if (!b || !r) return null;
  let age = r.y - b.y;
  if (r.mo < b.mo || (r.mo === b.mo && r.d < b.d)) age -= 1;
  return age;
}

function normalizeDbDate(val) {
  if (val == null || val === "") return null;
  if (typeof val === "string") return val.slice(0, 10);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const mo = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${mo}-${d}`;
  }
  return String(val).slice(0, 10);
}

function todayIsoLocal() {
  const now = new Date();
  const y = now.getFullYear();
  const mo = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${mo}-${d}`;
}

function assertReasonableBirthDateForRegistration(birthIso) {
  const b = isoDateParts(birthIso);
  const t = isoDateParts(todayIsoLocal());
  if (!b || !t) {
    const err = new Error("Укажите дату рождения в формате ГГГГ-ММ-ДД");
    err.statusCode = 400;
    throw err;
  }
  if (compareParts(b, t) > 0) {
    const err = new Error("Дата рождения не может быть в будущем");
    err.statusCode = 400;
    throw err;
  }
  const age = fullYearsBetween(birthIso, todayIsoLocal());
  if (age == null || age < 10) {
    const err = new Error("Регистрация доступна с 10 лет");
    err.statusCode = 400;
    throw err;
  }
  if (age > 120) {
    const err = new Error("Укажите корректную дату рождения");
    err.statusCode = 400;
    throw err;
  }
}

function assertReasonableBirthDateForPatch(birthIso) {
  const b = isoDateParts(birthIso);
  const t = isoDateParts(todayIsoLocal());
  if (!b || !t) {
    const err = new Error("Некорректная дата рождения");
    err.statusCode = 400;
    throw err;
  }
  if (compareParts(b, t) > 0) {
    const err = new Error("Дата рождения не может быть в будущем");
    err.statusCode = 400;
    throw err;
  }
  const age = fullYearsBetween(birthIso, todayIsoLocal());
  if (age == null || age < 10 || age > 120) {
    const err = new Error("Укажите корректную дату рождения");
    err.statusCode = 400;
    throw err;
  }
}

module.exports = {
  isoDateParts,
  fullYearsBetween,
  normalizeDbDate,
  todayIsoLocal,
  assertReasonableBirthDateForRegistration,
  assertReasonableBirthDateForPatch,
};
