const { prisma, toId } = require("../db/prisma");

async function getTokensByUserId(userId) {
  const user = await prisma.users.findUnique({
    where: { id: toId(userId) },
    select: {
      google_calendar_refresh_token: true,
      google_calendar_access_token: true,
      google_calendar_token_expiry: true,
      google_calendar_id: true,
    },
  });
  if (!user) return null;
  return {
    refresh_token: user.google_calendar_refresh_token,
    access_token: user.google_calendar_access_token,
    token_expiry: user.google_calendar_token_expiry,
    calendar_id: user.google_calendar_id,
  };
}

async function updateUser(userId, data) {
  const { count } = await prisma.users.updateMany({
    where: { id: toId(userId) },
    data: { ...data, updated_at: new Date() },
  });
  return count > 0;
}

/** Google присылает refresh_token только при первом входе: пустой не затирает сохранённый. */
async function saveTokens(userId, { refreshToken, accessToken, expiry, calendarId }) {
  return updateUser(userId, {
    google_calendar_refresh_token: refreshToken || undefined,
    google_calendar_access_token: accessToken || null,
    google_calendar_token_expiry: expiry ? new Date(expiry) : null,
    google_calendar_id: calendarId || undefined,
  });
}

async function clearTokens(userId) {
  return updateUser(userId, {
    google_calendar_refresh_token: null,
    google_calendar_access_token: null,
    google_calendar_token_expiry: null,
    google_calendar_id: null,
  });
}

module.exports = {
  getTokensByUserId,
  saveTokens,
  clearTokens,
};
