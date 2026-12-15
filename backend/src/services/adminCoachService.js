const adminCoachRepository = require("../repositories/adminCoachRepository");
const { mapMedia } = require("./coachChatService");
const coachClientsRepository = require("../repositories/coachClientsRepository");
const coachProfilesService = require("./coachProfilesService");

const ACTIVITY_LABELS = {
  client_assigned: "Назначен клиент",
  task_assigned: "Назначено упражнение",
  task_comment: "Комментарий к упражнению",
  chat_message: "Сообщение в чате",
  note: "Заметка тренера",
  program: "Программа клиента",
};

function displayName(first, last, email) {
  const name = `${first || ""} ${last || ""}`.trim();
  return name || email || "Пользователь";
}

function mapClient(row) {
  return {
    id: Number(row.id),
    email: row.email,
    firstName: row.first_name || "",
    lastName: row.last_name || "",
    displayName: displayName(row.first_name, row.last_name, row.email),
    assignedAt: row.assigned_at || null,
    messageCount: Number(row.message_count) || 0,
    lastMessageAt: row.last_message_at || null,
  };
}

function mapActivity(row) {
  const relatedName =
    (row.related_user_name && String(row.related_user_name).trim()) ||
    row.related_user_email ||
    null;
  return {
    kind: row.kind,
    label: ACTIVITY_LABELS[row.kind] || row.kind,
    occurredAt: row.occurred_at || null,
    relatedUserId: row.related_user_id != null ? Number(row.related_user_id) : null,
    relatedUserName: relatedName,
    title: row.title || null,
    detail: row.detail || null,
  };
}

function mapMessage(row) {
  return {
    id: Number(row.id),
    coachId: Number(row.coach_id),
    clientId: Number(row.client_id),
    senderId: Number(row.sender_id),
    senderName:
      (row.sender_name && String(row.sender_name).trim()) || row.sender_email || "Участник",
    body: row.body,
    media: mapMedia(row),
    createdAt: row.created_at,
  };
}

async function assertAdmin(actor) {
  if (!(actor?.roles || []).includes("ADMIN")) {
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }
}

async function getCoachOverview(actor, coachIdRaw) {
  await assertAdmin(actor);
  const coachId = Number(coachIdRaw);
  if (!Number.isFinite(coachId) || coachId <= 0) {
    const error = new Error("Некорректный id тренера");
    error.statusCode = 400;
    throw error;
  }

  const isCoach = await coachClientsRepository.userHasRole(coachId, "COACH");
  if (!isCoach) {
    const error = new Error("Пользователь не является тренером");
    error.statusCode = 404;
    throw error;
  }

  const [coach, clients, activity] = await Promise.all([
    coachProfilesService.getCoachProfile(coachId),
    adminCoachRepository.listClientsForCoach(coachId),
    adminCoachRepository.listActivityForCoach(coachId),
  ]);

  return {
    coach,
    clients: clients.map(mapClient),
    activity: activity.map(mapActivity),
  };
}

async function getCoachChat(actor, coachIdRaw, clientIdRaw) {
  await assertAdmin(actor);
  const coachId = Number(coachIdRaw);
  const clientId = Number(clientIdRaw);
  if (!Number.isFinite(coachId) || coachId <= 0 || !Number.isFinite(clientId) || clientId <= 0) {
    const error = new Error("Некорректные идентификаторы");
    error.statusCode = 400;
    throw error;
  }

  const isCoach = await coachClientsRepository.userHasRole(coachId, "COACH");
  if (!isCoach) {
    const error = new Error("Пользователь не является тренером");
    error.statusCode = 404;
    throw error;
  }

  const rows = await adminCoachRepository.listMessagesForPair(coachId, clientId);
  return {
    coachId,
    clientId,
    items: rows.map(mapMessage),
    readOnly: true,
  };
}

module.exports = {
  getCoachOverview,
  getCoachChat,
};
