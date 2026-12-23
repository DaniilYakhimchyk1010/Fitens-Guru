const notificationsRepository = require("../repositories/notificationsRepository");
const coachClientsRepository = require("../repositories/coachClientsRepository");
const authRepository = require("../repositories/authRepository");
const pushService = require("./pushService");

const ISO_WEEKDAY_RU_ON = {
  1: "в понедельник",
  2: "во вторник",
  3: "в среду",
  4: "в четверг",
  5: "в пятницу",
  6: "в субботу",
  7: "в воскресенье",
};

const SNIPPET_MAX = 140;

function snippet(raw, fallback = "") {
  const base = typeof raw === "string" && raw.trim() ? raw.trim().replace(/\s+/g, " ") : fallback;
  if (!base) return fallback || "…";
  return base.length <= SNIPPET_MAX ? base : `${base.slice(0, SNIPPET_MAX)}…`;
}

async function notifyUserSafe(userId, body, options) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0 || !body || typeof body !== "string") return;
  try {
    await notificationsRepository.insertNotification(uid, body.trim());
    // Не ждём: ответ пользователю не должен зависеть от сервиса пушей.
    pushService.sendToUser(uid, body.trim(), options);
  } catch (err) {
    console.error("[notifications] insert failed", err);
  }
}

async function notifyClientSafe(clientId, body, options) {
  await notifyUserSafe(clientId, body, options);
}

async function notifyWorkoutTodoAdded(clientId, title) {
  const t = snippet(title, "упражнение");
  await notifyClientSafe(
    clientId,
    `Новое упражнение в плане: «${t}».`,
    // Тренер добавляет упражнения подряд: на экране остаётся одно уведомление, а не десяток.
    { tag: "plan" }
  );
}

async function notifyWorkoutTodoCoachComment(clientId, title, comment) {
  const t = snippet(title, "упражнение");
  await notifyClientSafe(clientId, `Комментарий тренера, «${t}»: ${snippet(comment)}`);
}

async function notifyProgramAdded(clientId, name) {
  const n = snippet(name, "программа");
  await notifyClientSafe(clientId, `Новая программа от тренера: «${n}».`);
}

async function notifyProgramUpdated(clientId, name) {
  const n = snippet(name, "программа");
  await notifyClientSafe(clientId, `Тренер изменил программу «${n}».`);
}

async function notifyProgramRemoved(clientId, name) {
  const n = snippet(name, "программа");
  await notifyClientSafe(clientId, `Тренер удалил программу «${n}».`);
}

async function notifyCoachesClientTrainingScheduleChange(clientId, weekdayCode, kind) {
  const cid = Number(clientId);
  const wd = Number(weekdayCode);
  if (!Number.isFinite(cid) || cid <= 0 || !Number.isInteger(wd) || wd < 1 || wd > 7) return;

  const coachIds = await coachClientsRepository.listCoachIdsForClient(cid);
  if (!coachIds.length) return;

  const user = await authRepository.getUserById(cid);
  const display =
    [user?.first_name, user?.last_name]
      .map((x) => (x != null ? String(x).trim() : ""))
      .filter(Boolean)
      .join(" ")
      .trim() ||
    (user?.email != null ? String(user.email).trim() : "") ||
    "Клиент";
  const name = snippet(display, "Клиент");
  const onDay = ISO_WEEKDAY_RU_ON[wd];
  const body =
    kind === "added"
      ? `${name} теперь тренируется ${onDay}.`
      : `${name} больше не тренируется ${onDay}.`;
  await Promise.all(coachIds.map((coachUserId) => notifyUserSafe(coachUserId, body)));
}

async function notifyCoachesClientRemovedTrainingDay(clientId, weekdayCode) {
  await notifyCoachesClientTrainingScheduleChange(clientId, weekdayCode, "removed");
}

async function notifyCoachesClientAddedTrainingDay(clientId, weekdayCode) {
  await notifyCoachesClientTrainingScheduleChange(clientId, weekdayCode, "added");
}

function formatClientDisplay(user) {
  const display =
    [user?.first_name, user?.last_name]
      .map((x) => (x != null ? String(x).trim() : ""))
      .filter(Boolean)
      .join(" ")
      .trim() ||
    (user?.email != null ? String(user.email).trim() : "") ||
    "Клиент";
  const name = snippet(display, "Клиент");
  const email =
    user?.email != null && String(user.email).trim() ? String(user.email).trim() : "";
  return { name, email };
}

async function notifyAdminsNewClientRegistered(clientId) {
  const cid = Number(clientId);
  if (!Number.isFinite(cid) || cid <= 0) return;

  const adminIds = await authRepository.listActiveUserIdsByRole("ADMIN");
  if (!adminIds.length) return;

  const user = await authRepository.getUserById(cid);
  const { name, email } = formatClientDisplay(user);
  const body = email
    ? `Новый клиент: ${name} (${email}).`
    : `Новый клиент: ${name}.`;
  await Promise.all(adminIds.map((adminId) => notifyUserSafe(adminId, body)));
}

async function notifyCoachClientAssigned(coachId, clientId) {
  const cid = Number(clientId);
  const coachUserId = Number(coachId);
  if (!Number.isFinite(cid) || cid <= 0 || !Number.isFinite(coachUserId) || coachUserId <= 0) {
    return;
  }

  const user = await authRepository.getUserById(cid);
  const { name, email } = formatClientDisplay(user);
  const body = email
    ? `У вас новый клиент: ${name} (${email}).`
    : `У вас новый клиент: ${name}.`;
  await notifyUserSafe(coachUserId, body);
}

async function notifyAdmins(body) {
  const adminIds = await authRepository.listActiveUserIdsByRole("ADMIN");
  await Promise.all(adminIds.map((adminId) => notifyUserSafe(adminId, body)));
}

async function notifyAdminsCoachSubmitted(coachId) {
  const id = Number(coachId);
  if (!Number.isFinite(id) || id <= 0) return;
  const adminIds = await authRepository.listActiveUserIdsByRole("ADMIN");
  if (!adminIds.length) return;
  const user = await authRepository.getUserById(id);
  const { name, email } = formatClientDisplay(user);
  const who = email ? `${name} (${email})` : name;
  const body = `Карточка на проверку: ${who}. Откройте раздел «Модерация».`;
  await Promise.all(adminIds.map((adminId) => notifyUserSafe(adminId, body)));
}

const MODERATION_MESSAGES = {
  approve: () =>
    "Карточка одобрена. Оплатите размещение, и клиенты увидят вас в каталоге.",
  reject: (comment) =>
    `Карточку нужно доработать: «${snippet(comment, "без комментария")}». Исправьте её и отправьте снова.`,
  block: (comment) =>
    `Карточка заблокирована: «${snippet(comment, "без комментария")}».`,
  unblock: () => "Карточка разблокирована и снова проходит проверку.",
};

async function notifyCoachModerationResult(coachId, action, comment) {
  const build = MODERATION_MESSAGES[action];
  if (!build) return;
  await notifyUserSafe(coachId, build(comment));
}

async function notifyCoachLimitReached(coachId, limit) {
  await notifyUserSafe(
    coachId,
    `Все места заняты: ${limit} из ${limit}. В каталоге вы отмечены как «Пока занят». ` +
      "Чтобы взять больше клиентов, увеличьте лимит в разделе «Карточка тренера»."
  );
}

async function listForUser(userId) {
  const uid = Number(userId);
  const [items, unread_count] = await Promise.all([
    notificationsRepository.listRecentForUser(uid, 50),
    notificationsRepository.countUnreadForUser(uid),
  ]);
  return { items, unread_count };
}

async function markAllRead(userId) {
  await notificationsRepository.markAllReadForUser(Number(userId));
}

module.exports = {
  notifyUserSafe,
  notifyAdmins,
  notifyAdminsCoachSubmitted,
  notifyCoachModerationResult,
  notifyCoachLimitReached,
  notifyWorkoutTodoAdded,
  notifyWorkoutTodoCoachComment,
  notifyProgramAdded,
  notifyProgramUpdated,
  notifyProgramRemoved,
  notifyCoachesClientRemovedTrainingDay,
  notifyCoachesClientAddedTrainingDay,
  notifyAdminsNewClientRegistered,
  notifyCoachClientAssigned,
  listForUser,
  markAllRead,
};
