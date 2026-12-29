const crypto = require("crypto");
const env = require("../config/env");
const httpError = require("./httpError");

/**
 * Шифрование токенов перед записью в базу: AES-256-GCM.
 * Ключ берётся из GOOGLE_TOKEN_ENCRYPTION_KEY, поэтому копия базы без него бесполезна.
 * Формат: v1:<iv>:<метка подлинности>:<шифртекст>, части в base64url.
 */
const PREFIX = "v1:";

function isConfigured() {
  return Boolean(env.googleTokenKey);
}

function key() {
  if (!isConfigured()) throw httpError(503, "Google Календарь сейчас недоступен");
  return crypto.createHash("sha256").update(env.googleTokenKey).digest();
}

/** Владелец входит в проверку подлинности: шифртекст нельзя переставить другому пользователю. */
function encrypt(text, ownerId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(String(ownerId)));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(":");
}

function decrypt(value, ownerId) {
  const secret = key();
  try {
    const [iv, tag, data] = value.slice(PREFIX.length).split(":").map((part) => Buffer.from(part, "base64url"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", secret, iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(String(ownerId)));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw httpError(400, "Подключите Google Календарь заново");
  }
}

const isEncrypted = (value) => value.startsWith(PREFIX);

module.exports = { isConfigured, encrypt, decrypt, isEncrypted };
