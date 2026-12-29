const env = require("../config/env");
const authService = require("./authService");
const googleCalendarRepository = require("../repositories/googleCalendarRepository");
const tokenCipher = require("../utils/tokenCipher");
const httpError = require("../utils/httpError");

/**
 * Access-токены: пользователь → { token, expiresAt }. Живут около часа, поэтому хранятся только
 * в памяти; после перезапуска сервера новый токен выдаётся по refresh-токену из базы.
 */
const accessTokens = new Map();

function rememberAccessToken(userId, { accessToken, expiresIn }) {
  accessTokens.set(String(userId), { token: accessToken, expiresAt: expiryFromSeconds(expiresIn) });
}

/** Только события + email для embed — без calendar.readonly/calendars.get */
const CALENDAR_SCOPE = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

function isConfigured() {
  return authService.isGoogleOAuthConfigured() && tokenCipher.isConfigured();
}

function calendarRedirectUri() {
  return `${authService.publicAppBaseUrl()}/api/google-calendar/callback`;
}

function buildConnectUrl(state) {
  if (!isConfigured()) {
    throw httpError(503, "Google Календарь сейчас недоступен");
  }
  const params = new URLSearchParams({
    client_id: env.googleOAuth.clientId,
    redirect_uri: calendarRedirectUri(),
    response_type: "code",
    scope: CALENDAR_SCOPE,
    access_type: "offline",
    include_granted_scopes: "false",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function exchangeCodeForTokens(code) {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleOAuth.clientId,
      client_secret: env.googleOAuth.clientSecret,
      redirect_uri: calendarRedirectUri(),
      grant_type: "authorization_code",
    }),
  });
  const data = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok) {
    throw httpError(400, data.error_description || data.error || "Не удалось получить токен Google");
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || null,
    expiresIn: Number(data.expires_in) || 3600,
  };
}

async function fetchGoogleEmail(accessToken) {
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const profile = await profileRes.json().catch(() => ({}));
  if (!profileRes.ok) {
    return null;
  }
  return profile.email ? String(profile.email) : null;
}

function expiryFromSeconds(expiresIn) {
  const ms = Math.max(60, Number(expiresIn) || 3600) * 1000;
  return Date.now() + ms - 30_000;
}

async function saveOAuthTokens(userId, tokens) {
  if (!tokens.refreshToken && !(await googleCalendarRepository.getConnection(userId))) {
    throw httpError(
      400,
      "Google не вернул refresh_token. Отключите доступ приложения в аккаунте Google и подключите снова."
    );
  }
  const calendarId = tokens.accessToken ? await fetchGoogleEmail(tokens.accessToken) : null;
  await googleCalendarRepository.saveConnection(userId, { refreshToken: tokens.refreshToken, calendarId });
  rememberAccessToken(userId, tokens);
}

function buildEmbedUrl(calendarId) {
  const params = new URLSearchParams({
    src: calendarId,
    ctz: "Europe/Moscow",
    hl: "ru",
    mode: "WEEK",
    showTitle: "0",
    showNav: "1",
    showDate: "1",
    showPrint: "0",
    showTabs: "1",
    showCalendars: "0",
    showTz: "0",
  });
  return `https://calendar.google.com/calendar/embed?${params.toString()}`;
}

function isInsufficientScopeError(error) {
  const msg = String(error?.message || "");
  return /insufficient.*(scope|authentication)/i.test(msg) || /ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(msg);
}

async function getConnectionStatus(userId) {
  const row = await googleCalendarRepository.getConnection(userId);
  if (!row) {
    return {
      configured: isConfigured(),
      connected: false,
      calendarId: null,
      embedUrl: null,
    };
  }

  let calendarId = row.calendar_id || null;
  if (!calendarId) {
    try {
      calendarId = await fetchGoogleEmail(await getValidAccessToken(userId));
      if (calendarId) await googleCalendarRepository.saveConnection(userId, { calendarId });
    } catch {
      calendarId = null;
    }
  }

  return {
    configured: isConfigured(),
    connected: true,
    calendarId,
    embedUrl: calendarId ? buildEmbedUrl(calendarId) : null,
  };
}

async function forgetConnection(userId) {
  accessTokens.delete(String(userId));
  await googleCalendarRepository.deleteConnection(userId);
}

async function disconnect(userId) {
  await forgetConnection(userId);
  return { connected: false };
}

async function refreshAccessToken(refreshToken) {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.googleOAuth.clientId,
      client_secret: env.googleOAuth.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok) {
    throw httpError(401, data.error_description || data.error || "Сессия Google Calendar истекла");
  }
  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in) || 3600,
  };
}

async function getValidAccessToken(userId) {
  const refreshToken = await googleCalendarRepository.getRefreshToken(userId);
  if (!refreshToken) {
    throw httpError(400, "Google Календарь не подключён");
  }
  const cached = accessTokens.get(String(userId));
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  const refreshed = await refreshAccessToken(refreshToken);
  rememberAccessToken(userId, refreshed);
  return refreshed.accessToken;
}

function mapEvent(item) {
  if (!item) return null;
  const start = item.start?.date || item.start?.dateTime || null;
  const end = item.end?.date || item.end?.dateTime || null;
  return {
    id: item.id,
    title: item.summary || "Без названия",
    body: item.description || "",
    start,
    end,
    htmlLink: item.htmlLink || null,
    allDay: Boolean(item.start?.date),
  };
}

async function calendarFetch(userId, path, options = {}) {
  const accessToken = await getValidAccessToken(userId);
  const res = await fetch(`https://www.googleapis.com/calendar/v3${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) {
    return null;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.message || data?.error_description || data?.error || "Ошибка Google Calendar API";
    const error = new Error(message);
    error.statusCode = res.status === 401 ? 401 : 400;
    if (isInsufficientScopeError(error) || /insufficient/i.test(message)) {
      await forgetConnection(userId);
      error.message =
        "Недостаточно прав Google. Подключите календарь заново и разрешите доступ к событиям.";
      error.statusCode = 403;
    }
    throw error;
  }
  return data;
}

function assertCoach(actor) {
  if (!actor?.roles?.includes("COACH")) {
    throw httpError(403, "Нет доступа");
  }
}

async function listEvents(actor) {
  assertCoach(actor);
  const timeMin = new Date();
  timeMin.setMonth(timeMin.getMonth() - 1);
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    maxResults: "50",
    singleEvents: "true",
    orderBy: "startTime",
  });
  const data = await calendarFetch(actor.id, `/calendars/primary/events?${params.toString()}`);
  const items = Array.isArray(data?.items) ? data.items.map(mapEvent).filter(Boolean) : [];
  return { items, connected: true };
}

function ymdToday() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addOneDayYmd(ymd) {
  const [y, m, d] = String(ymd).split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + 1);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function normalizeHm(value, fallback) {
  const raw = String(value || "").trim();
  if (/^\d{2}:\d{2}$/.test(raw)) return raw;
  if (/^\d{2}:\d{2}:\d{2}$/.test(raw)) return raw.slice(0, 5);
  return fallback;
}

function addMinutesToHm(hm, minutes) {
  const [h, m] = hm.split(":").map(Number);
  const total = h * 60 + m + Number(minutes || 0);
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const mm = String(wrapped % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

async function createEvent(actor, body) {
  assertCoach(actor);
  const title = String(body?.title || "").trim().slice(0, 200);
  const text = String(body?.body || "").trim();
  if (!text && !title) {
    throw httpError(400, "Введите текст заметки");
  }
  const date = String(body?.date || "").trim() || ymdToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw httpError(400, "Некорректная дата");
  }

  const timeZone = "Europe/Moscow";
  const startTime = normalizeHm(body?.startTime || body?.time, "");
  const allDay = Boolean(body?.allDay) || !startTime;

  let payload;
  if (allDay) {
    payload = {
      summary: title || "Заметка",
      description: text,
      start: { date },
      end: { date: addOneDayYmd(date) },
    };
  } else {
    const durationMin = Math.min(
      24 * 60,
      Math.max(15, Number(body?.durationMinutes) || 60)
    );
    const endTime = normalizeHm(body?.endTime, addMinutesToHm(startTime, durationMin));
    payload = {
      summary: title || "Заметка",
      description: text,
      start: { dateTime: `${date}T${startTime}:00`, timeZone },
      end: { dateTime: `${date}T${endTime}:00`, timeZone },
    };
  }

  const created = await calendarFetch(actor.id, "/calendars/primary/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return mapEvent(created);
}

async function removeEvent(actor, eventId) {
  assertCoach(actor);
  const id = String(eventId || "").trim();
  if (!id) {
    throw httpError(400, "Не указан id события");
  }
  await calendarFetch(actor.id, `/calendars/primary/events/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  return { success: true };
}

module.exports = {
  isConfigured,
  buildConnectUrl,
  exchangeCodeForTokens,
  saveOAuthTokens,
  getConnectionStatus,
  disconnect,
  listEvents,
  createEvent,
  removeEvent,
  publicAppBaseUrl: authService.publicAppBaseUrl,
};
