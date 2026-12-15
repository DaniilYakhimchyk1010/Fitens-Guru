/**
 * Нормализует URL медиа к относительному пути /api/uploads/...
 * Абсолютные https://host/... ломаются при смене домена / ngrok / Telegram.
 */
function normalizeMediaUrl(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;

  if (raw.startsWith("/api/uploads/")) {
    return raw;
  }

  try {
    const parsed = new URL(raw, "https://placeholder.local");
    if (parsed.pathname.startsWith("/api/uploads/")) {
      return `${parsed.pathname}${parsed.search || ""}`;
    }
  } catch {
    // fall through
  }

  const match = raw.match(/\/api\/uploads\/[^\s?#]+/);
  return match ? match[0] : raw;
}

function buildUploadUrl(kind, filename) {
  const safe = encodeURIComponent(String(filename || "").trim());
  if (!safe) return null;
  const folder = String(kind || "").replace(/[^a-z]/gi, "");
  if (!folder) return null;
  return `/api/uploads/${folder}/${safe}`;
}

module.exports = {
  normalizeMediaUrl,
  buildUploadUrl,
};
