const env = require("../config/env");
const authService = require("./authService");
const googleCalendarRepository = require("../repositories/googleCalendarRepository");

/** Только события + email для embed — без calendar.readonly/calendars.get */
const CALENDAR_SCOPE = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
].join(" ");

function isConfigured() {
  return authService.isGoogleOAuthConfigured();
}

function calendarRedirectUri() {
  return `${authService.publicAppBaseUrl()}/api/google-calendar/callback`;
}

function buildConnectUrl(state) {
  if (!isConfigured()) {
    const error = new Error("Google OAuth не настроен (GOOGLE_OAUTH_CLIENT_ID / SECRET)");
    error.statusCode = 503;
    throw error;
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
    const error = new Error(data.error_description || data.error || "Не удалось получить токен Google");
    error.statusCode = 400;
    throw error;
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
  return new Date(Date.now() + ms - 30_000);
}

async function saveOAuthTokens(userId, tokens) {
  if (!tokens.refreshToken) {
    const existing = await googleCalendarRepository.getTokensByUserId(userId);
    if (!existing?.refresh_token) {
      const error = new Error(
        "Google не вернул refresh_token. Отключите доступ приложения в аккаунте Google и подключите снова."
      );
      error.statusCode = 400;
      throw error;
    }
  }
  const calendarId = tokens.accessToken ? await fetchGoogleEmail(tokens.accessToken) : null;
  await googleCalendarRepository.saveTokens(userId, {
    refreshToken: tokens.refreshToken,
    accessToken: tokens.accessToken,
    expiry: expiryFromSeconds(tokens.expiresIn),
    calendarId,
  });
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
  const row = await googleCalendarRepository.getTokensByUserId(userId);
  const connected = Boolean(row?.refresh_token);
  if (!connected) {
    return {
      configured: isConfigured(),
      connected: false,
      calendarId: null,
      embedUrl: null,
    };
  }

  let calendarId = row.calendar_id || null;
  if (!calendarId && row.access_token) {
    try {
      calendarId = await fetchGoogleEmail(row.access_token);
      if (calendarId) {
        await googleCalendarRepository.saveTokens(userId, {
          refreshToken: null,
          accessToken: row.access_token,
          expiry: row.token_expiry,
          calendarId,
        });
      }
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

async function disconnect(userId) {
  await googleCalendarRepository.clearTokens(userId);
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
    const error = new Error(data.error_description || data.error || "Сессия Google Calendar истекла");
    error.statusCode = 401;
    throw error;
  }
  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in) || 3600,
  };
}

async function getValidAccessToken(userId) {
  const row = await googleCalendarRepository.getTokensByUserId(userId);
  if (!row?.refresh_token) {
    const error = new Error("Google Календарь не подключён");
    error.statusCode = 400;
    throw error;
  }
  const expiry = row.token_expiry ? new Date(row.token_expiry).getTime() : 0;
  if (row.access_token && expiry > Date.now()) {
    return row.access_token;
  }
  const refreshed = await refreshAccessToken(row.refresh_token);
  await googleCalendarRepository.saveTokens(userId, {
    refreshToken: null,
    accessToken: refreshed.accessToken,
    expiry: expiryFromSeconds(refreshed.expiresIn),
    calendarId: null,
  });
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
      await googleCalendarRepository.clearTokens(userId);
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
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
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
    const error = new Error("Введите текст заметки");
    error.statusCode = 400;
    throw error;
  }
  const date = String(body?.date || "").trim() || ymdToday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const error = new Error("Некорректная дата");
    error.statusCode = 400;
    throw error;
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
    const error = new Error("Не указан id события");
    error.statusCode = 400;
    throw error;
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
