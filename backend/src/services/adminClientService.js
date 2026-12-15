const adminClientRepository = require("../repositories/adminClientRepository");
const { mapMedia } = require("./coachChatService");
const adminCoachRepository = require("../repositories/adminCoachRepository");
const coachClientsRepository = require("../repositories/coachClientsRepository");
const paymentsRepository = require("../repositories/paymentsRepository");
const { getClientAccess } = require("./clientAccess");

function displayName(first, last, email) {
  const name = `${first || ""} ${last || ""}`.trim();
  return name || email || "Пользователь";
}

function mapPayment(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    amountCents: row.amount_cents,
    currency: row.currency,
    productCode: row.product_code,
    productName: row.product_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row) {
  return {
    id: Number(row.id),
    coachId: Number(row.coach_id),
    clientId: Number(row.client_id),
    senderId: Number(row.sender_id),
    senderName:
      (row.sender_name && String(row.sender_name).trim()) ||
      row.sender_email ||
      "Участник",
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

async function getClientOverview(actor, clientIdRaw) {
  await assertAdmin(actor);
  const clientId = Number(clientIdRaw);
  if (!Number.isFinite(clientId) || clientId <= 0) {
    const error = new Error("Некорректный id клиента");
    error.statusCode = 400;
    throw error;
  }

  const isClient = await coachClientsRepository.userHasRole(clientId, "CLIENT");
  if (!isClient) {
    const error = new Error("Пользователь не является клиентом");
    error.statusCode = 404;
    throw error;
  }

  const row = await adminClientRepository.getClientUserRow(clientId);
  if (!row) {
    const error = new Error("Клиент не найден");
    error.statusCode = 404;
    throw error;
  }

  const [access, paymentRows] = await Promise.all([
    getClientAccess(clientId),
    paymentsRepository.listPaymentsByUserId(clientId),
  ]);

  const coach =
    row.coach_id != null
      ? {
          id: Number(row.coach_id),
          email: row.coach_email || "",
          firstName: row.coach_first_name || "",
          lastName: row.coach_last_name || "",
          displayName: displayName(
            row.coach_first_name,
            row.coach_last_name,
            row.coach_email
          ),
          assignedAt: row.coach_assigned_at || null,
        }
      : null;

  return {
    client: {
      id: Number(row.id),
      email: row.email,
      firstName: row.first_name || "",
      lastName: row.last_name || "",
      displayName: displayName(row.first_name, row.last_name, row.email),
      birthDate: row.birth_date || null,
      gender: row.gender || null,
      phone: row.phone || null,
      isActive: row.is_active !== false,
      createdAt: row.created_at || null,
      photoUrl: require("../utils/mediaUrl").normalizeMediaUrl(row.photo_url),
      trainingGoal: row.training_goal || "",
      heightCm: row.height_cm != null ? Number(row.height_cm) : null,
      weightKg: row.weight_kg != null ? Number(row.weight_kg) : null,
      bodyFatPct: row.body_fat_pct != null ? Number(row.body_fat_pct) : null,
      healthConstraints: row.health_constraints || "",
      profileNotes: row.profile_notes || "",
      messageCount: Number(row.message_count) || 0,
      lastMessageAt: row.last_message_at || null,
    },
    coach,
    access: {
      hasCoach: access.hasCoach,
      chat: access.features.chat,
      nutrition: access.features.nutrition,
    },
    payments: (paymentRows || []).map(mapPayment),
  };
}

async function getClientChat(actor, clientIdRaw) {
  await assertAdmin(actor);
  const clientId = Number(clientIdRaw);
  if (!Number.isFinite(clientId) || clientId <= 0) {
    const error = new Error("Некорректный id клиента");
    error.statusCode = 400;
    throw error;
  }

  const coachIds = await coachClientsRepository.listCoachIdsForClient(clientId);
  const coachId = coachIds[0] || null;
  if (!coachId) {
    return { coachId: null, clientId, items: [], readOnly: true };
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
  getClientOverview,
  getClientChat,
};
