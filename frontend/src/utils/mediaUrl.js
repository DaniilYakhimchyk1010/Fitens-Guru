/**
 * Если API на другом адресе (мобильное приложение: VITE_API_BASE_URL=http://…/api),
 * относительные пути /api/uploads/... нужно вести туда же, а не на origin страницы.
 */
const MEDIA_ORIGIN = (() => {
  const base = String(import.meta.env.VITE_API_BASE_URL || "").trim();
  if (!/^https?:\/\//i.test(base)) return "";
  try {
    return new URL(base).origin;
  } catch {
    return "";
  }
})();

/** Приводит URL фото к пути /api/uploads/... (работает через nginx / Mini App / мобильное приложение). */
export function normalizeMediaUrl(value) {
  const path = normalizeMediaPath(value);
  return path && MEDIA_ORIGIN && path.startsWith("/api/uploads/") ? `${MEDIA_ORIGIN}${path}` : path;
}

function normalizeMediaPath(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (raw.startsWith("/api/uploads/")) return raw;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.pathname.startsWith("/api/uploads/")) {
      return `${parsed.pathname}${parsed.search || ""}`;
    }
  } catch {
    // ignore
  }
  const match = raw.match(/\/api\/uploads\/[^\s?#]+/);
  return match ? match[0] : raw;
}

export function userPhotoUrl(user) {
  if (!user) return null;
  return normalizeMediaUrl(user.photoUrl || user.photo_url || null);
}
