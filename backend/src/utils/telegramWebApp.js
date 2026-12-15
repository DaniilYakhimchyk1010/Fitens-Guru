const crypto = require("crypto");

/**
 * Validate Telegram Mini App initData (HMAC-SHA-256 with bot token).
 * @see https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
function validateTelegramInitData(initData, botToken, maxAgeSeconds = 86400) {
  if (!botToken || typeof botToken !== "string") {
    const error = new Error("Telegram бот не настроен на сервере");
    error.statusCode = 503;
    throw error;
  }
  const raw = String(initData || "").trim();
  if (!raw) {
    const error = new Error("Нет данных Telegram (initData)");
    error.statusCode = 400;
    throw error;
  }

  const params = new URLSearchParams(raw);
  const hash = params.get("hash");
  if (!hash) {
    const error = new Error("Некорректные данные Telegram: нет hash");
    error.statusCode = 400;
    throw error;
  }

  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key === "hash") continue;
    pairs.push(`${key}=${value}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const calculated = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const hashBuf = Buffer.from(hash, "hex");
  const calcBuf = Buffer.from(calculated, "hex");
  if (
    hashBuf.length !== calcBuf.length ||
    !crypto.timingSafeEqual(hashBuf, calcBuf)
  ) {
    const error = new Error("Подпись Telegram initData недействительна");
    error.statusCode = 401;
    throw error;
  }

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || authDate <= 0) {
    const error = new Error("Некорректный auth_date");
    error.statusCode = 400;
    throw error;
  }
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (age > maxAgeSeconds) {
    const error = new Error("Данные Telegram устарели — откройте Mini App снова");
    error.statusCode = 401;
    throw error;
  }

  let user = null;
  const userRaw = params.get("user");
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      const error = new Error("Некорректный профиль Telegram user");
      error.statusCode = 400;
      throw error;
    }
  }
  if (!user || user.id == null) {
    const error = new Error("В initData нет пользователя Telegram");
    error.statusCode = 400;
    throw error;
  }

  return {
    user: {
      id: Number(user.id),
      firstName: String(user.first_name || "").trim(),
      lastName: String(user.last_name || "").trim(),
      username: user.username ? String(user.username) : null,
      languageCode: user.language_code || null,
      photoUrl: user.photo_url || null,
    },
    authDate,
    queryId: params.get("query_id") || null,
  };
}

module.exports = {
  validateTelegramInitData,
};
