const { prisma, toId } = require("../db/prisma");
const tokenCipher = require("../utils/tokenCipher");

/** Подключение без расшифровки токена: для проверки статуса. */
async function getConnection(userId) {
  return prisma.google_calendar_connections.findUnique({
    where: { user_id: toId(userId) },
    select: { calendar_id: true },
  });
}

async function getRefreshToken(userId) {
  const row = await prisma.google_calendar_connections.findUnique({
    where: { user_id: toId(userId) },
    select: { refresh_token_encrypted: true },
  });
  return row ? tokenCipher.decrypt(row.refresh_token_encrypted, userId) : null;
}

/** Google присылает refresh-токен не при каждом входе: без нового остаётся сохранённый. */
async function saveConnection(userId, { refreshToken, calendarId }) {
  const id = toId(userId);
  const data = { calendar_id: calendarId || undefined, updated_at: new Date() };
  if (!refreshToken) {
    await prisma.google_calendar_connections.updateMany({ where: { user_id: id }, data });
    return;
  }
  data.refresh_token_encrypted = tokenCipher.encrypt(refreshToken, userId);
  await prisma.google_calendar_connections.upsert({
    where: { user_id: id },
    create: { user_id: id, ...data },
    update: data,
  });
}

async function deleteConnection(userId) {
  await prisma.google_calendar_connections.deleteMany({ where: { user_id: toId(userId) } });
}

/** Шифрует токены, которые миграция перенесла из users открытым текстом. */
async function encryptLegacyTokens() {
  const rows = await prisma.google_calendar_connections.findMany({
    select: { user_id: true, refresh_token_encrypted: true },
  });
  const legacy = rows.filter((row) => !tokenCipher.isEncrypted(row.refresh_token_encrypted));
  if (!legacy.length) return 0;
  if (!tokenCipher.isConfigured()) {
    console.warn("Токены Google Календаря не зашифрованы: задайте GOOGLE_TOKEN_ENCRYPTION_KEY");
    return 0;
  }
  for (const row of legacy) {
    await prisma.google_calendar_connections.updateMany({
      where: { user_id: row.user_id, refresh_token_encrypted: row.refresh_token_encrypted },
      data: { refresh_token_encrypted: tokenCipher.encrypt(row.refresh_token_encrypted, row.user_id) },
    });
  }
  return legacy.length;
}

module.exports = { getConnection, getRefreshToken, saveConnection, deleteConnection, encryptLegacyTokens };
