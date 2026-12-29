const webPush = require("web-push");
const env = require("../config/env");
const pushRepository = require("../repositories/pushRepository");
const httpError = require("../utils/httpError");

/**
 * Push-уведомления браузера (Web Push). Включаются ключами VAPID_PUBLIC_KEY и VAPID_PRIVATE_KEY,
 * без них сервер работает как раньше: уведомления видны только в колокольчике.
 */
const MAX_BROWSERS = 10;
const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const REPEAT_MS = 60_000;

/** Адрес подписки присылает браузер, и сервер сам на него обращается: чужие адреса не принимаем. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)+notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;

const { publicKey, privateKey, subject } = env.push;
const enabled = Boolean(publicKey && privateKey);
const vapidDetails = { subject, publicKey, privateKey };

function getPublicKey() {
  return enabled ? publicKey : null;
}

function parseEndpoint(value) {
  const text = String(value ?? "");
  const url = text.length <= 2000 && URL.canParse(text) ? new URL(text) : null;
  if (!url || url.protocol !== "https:" || url.port || !PUSH_HOSTS.test(url.hostname)) {
    throw httpError(400, "Этот браузер не поддерживает уведомления");
  }
  return text;
}

async function subscribe(userId, body = {}) {
  if (!enabled) throw httpError(503, "Уведомления на устройство пока недоступны");
  const endpoint = parseEndpoint(body.endpoint);
  const { p256dh, auth } = body.keys || {};
  // Длины заданы стандартом: 65 и 16 байт в base64url.
  if (!/^[\w-]{87}=?$/.test(p256dh) || !/^[\w-]{22}(==)?$/.test(auth)) {
    throw httpError(400, "Некорректная подписка браузера");
  }
  await pushRepository.save(userId, { endpoint, wpKey: p256dh, auth });
  await pushRepository.trim(userId, MAX_BROWSERS);
}

async function unsubscribe(userId, body = {}) {
  await pushRepository.remove(userId, String(body.endpoint ?? ""));
}

async function sendOne(subscription, payload) {
  const { id, endpoint, wp_key: p256dh, auth } = subscription;
  try {
    await webPush.sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
      vapidDetails,
      TTL: TTL_SECONDS,
      timeout: TIMEOUT_MS,
    });
  } catch (error) {
    // Пользователь отозвал разрешение или удалил браузер.
    if (error.statusCode === 404 || error.statusCode === 410) await pushRepository.removeById(id);
    else console.error("[push] не отправлено", error.statusCode || error.message);
  }
}

/** Упражнение на несколько дней создаёт несколько одинаковых уведомлений подряд: пуш нужен один. */
const recent = new Set();
function isRepeat(userId, body) {
  const key = `${userId}:${body}`;
  if (recent.has(key)) return true;
  recent.add(key);
  setTimeout(() => recent.delete(key), REPEAT_MS).unref();
  return false;
}

/**
 * Отправляет пуш во все браузеры пользователя. Ошибок не бросает: основное действие от пуша не зависит.
 * Уведомления с одинаковым tag заменяют друг друга, а повтор того же текста в течение минуты не отправляется.
 */
async function sendToUser(userId, body, { tag } = {}) {
  if (!enabled || (tag && isRepeat(userId, body))) return;
  try {
    const subscriptions = await pushRepository.listForActiveUser(userId);
    const payload = JSON.stringify({ body, tag });
    await Promise.all(subscriptions.map((s) => sendOne(s, payload)));
  } catch (error) {
    console.error("[push] не отправлено", error);
  }
}

module.exports = { getPublicKey, subscribe, unsubscribe, sendToUser };
