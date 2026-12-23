const coachChatRepository = require("../repositories/coachChatRepository");
const authRepository = require("../repositories/authRepository");
const notificationsService = require("./notificationsService");
const { getClientAccess } = require("./clientAccess");
const { removeFile } = require("../utils/fileStorage");
const httpError = require("../utils/httpError");

/**
 * Чат тренера и клиента. Писать можно, пока идёт сотрудничество с чатом в тарифе;
 * читать прежнюю переписку — всегда.
 */

const PAGE = 50;
const NEW_PAGE = 200;
const BODY_MAX = 2000;
const PREVIEW_MAX = 100;
const MAX_SIDE = 20000;

function parseId(value, message = "Переписка не найдена") {
  if (!/^\d{1,18}$/.test(String(value ?? ""))) throw httpError(404, message);
  return String(value);
}

const optionalId = (value) => (value == null || value === "" ? null : parseId(value, "Сообщение не найдено"));
const sideOf = (actor) => (actor.roles.includes("COACH") ? "coach" : "client");
const nameOf = (u) => [u?.first_name, u?.last_name].map((x) => String(x ?? "").trim()).filter(Boolean).join(" ");

function mapMessage(row) {
  return {
    id: Number(row.id),
    coachId: Number(row.coach_id),
    clientId: Number(row.client_id),
    senderId: Number(row.sender_id),
    body: row.body,
    media: mapMedia(row),
    task: row.task_title ? { title: row.task_title, date: row.task_date } : null,
    createdAt: row.created_at,
  };
}

/** Файл открывается по GET /api/coach-chat/media/:id сообщения. */
function mapMedia(row) {
  return row.media_kind ? { kind: row.media_kind, width: row.media_width, height: row.media_height } : null;
}

async function resolvePair(actor, params = {}) {
  let pair;
  if (sideOf(actor) === "coach") {
    pair = { coachId: String(actor.id), clientId: parseId(params.clientId) };
  } else {
    const coachId = params.coachId || (await getClientAccess(actor.id)).coachId;
    if (!coachId) throw httpError(404, "У вас пока нет тренера");
    pair = { coachId: parseId(coachId), clientId: String(actor.id) };
  }
  const state = await coachChatRepository.getPairState(pair.coachId, pair.clientId);
  if (!state.has_messages && !state.can_write) throw httpError(404, "Переписка не найдена");
  return { ...pair, canWrite: state.can_write };
}

async function listDialogs(actor) {
  const side = sideOf(actor);
  const rows = await coachChatRepository.listDialogs(actor.id, side);
  return rows.map((r) => ({
    peerId: Number(r.peer_id),
    name: nameOf(r) || (side === "coach" ? r.email : "Тренер"),
    photoUrl: r.photo_url || null,
    unread: r.unread,
    canWrite: r.can_write,
    lastMessage: r.last_id
      ? {
          mediaKind: r.last_media_kind,
          body: r.last_body.replace(/\s+/g, " ").slice(0, PREVIEW_MAX),
          isMine: String(r.last_sender_id) === String(actor.id),
          createdAt: r.last_at,
        }
      : null,
  }));
}

async function getUnreadCount(actor) {
  return coachChatRepository.countUnread(actor.id, sideOf(actor));
}

async function listMessages(actor, query = {}) {
  const pair = await resolvePair(actor, query);
  const after = optionalId(query.after);
  const before = optionalId(query.before);
  const limit = after != null ? NEW_PAGE : PAGE;
  // Лишняя строка показывает, есть ли сообщения дальше.
  const rows = await coachChatRepository.listMessages(pair.coachId, pair.clientId, { before, after, limit: limit + 1 });
  const hasMore = rows.length > limit;
  const page = !hasMore ? rows : after != null ? rows.slice(0, limit) : rows.slice(1);
  const peerReadId = await coachChatRepository.getPeerReadId(pair.coachId, pair.clientId, actor.id);
  return {
    coachId: Number(pair.coachId),
    clientId: Number(pair.clientId),
    canWrite: pair.canWrite,
    peerReadId: peerReadId ? Number(peerReadId) : 0,
    hasMore,
    items: page.map(mapMessage),
  };
}

async function resolveWritablePair(actor, params) {
  const pair = await resolvePair(actor, params);
  if (!pair.canWrite) throw httpError(403, "Писать можно, пока идёт сотрудничество и чат входит в тариф");
  return pair;
}

function parseText(value) {
  const text = String(value ?? "").trim();
  if (text.length > BODY_MAX) throw httpError(400, `Сообщение должно быть не длиннее ${BODY_MAX} символов`);
  return text;
}

/** Размеры присылает клиент: по ним место под кадр занято до загрузки файла. */
function parseSide(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= MAX_SIDE ? n : null;
}

async function saveMessage(actor, pair, { body, media = null }) {
  const recipientId = sideOf(actor) === "coach" ? pair.clientId : pair.coachId;
  const alreadyUnread = await coachChatRepository.countUnreadInPair(pair.coachId, pair.clientId, recipientId);
  const row = await coachChatRepository.createMessage({ ...pair, senderId: actor.id, body, media });
  // Одно уведомление на серию непрочитанных сообщений.
  if (!alreadyUnread) {
    const sender = await authRepository.getUserById(actor.id);
    await notificationsService.notifyUserSafe(recipientId, `Новое сообщение: ${nameOf(sender) || "чат"}.`);
  }
  return mapMessage(row);
}

async function sendMessage(actor, body = {}) {
  const pair = await resolveWritablePair(actor, body);
  const text = parseText(body.body);
  if (!text) throw httpError(400, "Введите сообщение");
  return saveMessage(actor, pair, { body: text });
}

/**
 * Комментарий тренера к упражнению. Приходит и без чата в тарифе: клиент сможет его прочитать, но не ответить.
 * Права на клиента и уведомление — в workoutTodosService.
 */
async function sendTaskComment(coachId, clientId, { body, title, date }) {
  const row = await coachChatRepository.createMessage({
    coachId,
    clientId,
    senderId: coachId,
    body,
    task: { title: String(title || "Упражнение").slice(0, 200), date },
  });
  return mapMessage(row);
}

/** media — { kind, file } от uploadChatMedia. Если сообщение не сохранилось, файл удаляется. */
async function sendMedia(actor, params, body = {}, media) {
  try {
    const pair = await resolveWritablePair(actor, params);
    return await saveMessage(actor, pair, {
      body: parseText(body.body),
      media: { ...media, width: parseSide(body.width), height: parseSide(body.height) },
    });
  } catch (error) {
    await removeFile("chat", media.file);
    throw error;
  }
}

async function getMediaFile(actor, messageId) {
  const media = await coachChatRepository.getMedia(parseId(messageId, "Файл не найден"));
  const isMember = media && [media.coach_id, media.client_id].some((id) => String(id) === String(actor.id));
  if (!media || !(isMember || actor.roles.includes("ADMIN"))) throw httpError(404, "Файл не найден");
  return media.media_file;
}

async function markRead(actor, body = {}) {
  const pair = await resolvePair(actor, body);
  await coachChatRepository.markRead(pair.coachId, pair.clientId, actor.id, parseId(body.upTo, "Сообщение не найдено"));
  return getUnreadCount(actor);
}

module.exports = {
  listDialogs,
  getUnreadCount,
  listMessages,
  resolveWritablePair,
  sendMessage,
  sendTaskComment,
  sendMedia,
  getMediaFile,
  markRead,
  mapMedia,
};
