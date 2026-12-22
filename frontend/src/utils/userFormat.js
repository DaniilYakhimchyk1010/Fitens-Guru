import { formatNumber } from "./intInput";

/** Имя и фамилия из полей API (first_name / last_name). */
export function formatFullName(client) {
  if (!client) return "";
  const parts = [client.first_name, client.last_name]
    .map((x) => (x != null ? String(x).trim() : ""))
    .filter(Boolean);
  return parts.join(" ");
}

export function formatShortDateRu(value) {
  if (value == null || value === "") return "—";
  const s = String(value).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "—";
  const [y, mo, d] = s.split("-");
  return `${d}.${mo}.${y}`;
}

export function formatMetricNum(value, unit = "") {
  if (value == null || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  const text = formatNumber(Math.round(n * 10) / 10);
  return unit ? `${text} ${unit}` : text;
}

export function formatUserListLabel(user) {
  if (!user?.email) return "";
  const name = formatFullName(user);
  return name ? `${user.email}, ${name}` : user.email;
}

/** Имя для шапки: имя человека или начало почты. */
export function shortName(user) {
  return String(user.firstName || "").trim() || user.email.split("@")[0] || user.email;
}

export function profileFullName(user) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || shortName(user);
}

export function profileInitials(user) {
  return `${(user.firstName || shortName(user) || "?").charAt(0)}${(user.lastName || "").charAt(0)}`.toUpperCase();
}
