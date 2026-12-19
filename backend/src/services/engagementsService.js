const { prisma, toId } = require("../db/prisma");
const notificationsService = require("./notificationsService");
const coachCapacityService = require("./coachCapacityService");
const reviewsService = require("./reviewsService");
const { getActiveProvider } = require("./paymentProviders");
const { formatDateRu } = require("../utils/formatDateRu");
const httpError = require("../utils/httpError");

/**
 * Сотрудничество клиента и тренера (coach_engagements) — единственный путь, которым
 * клиент попадает к тренеру:
 *
 *   requested ──accept──▶ pending_payment ──оплата──▶ active ──end──▶ completed
 *       │                      │                         (тариф с ценой 0 — сразу active)
 *       ├──reject (тренер)──▶ rejected
 *       └──cancel (клиент)──▶ canceled ◀──cancel── pending_payment
 *
 * Правила:
 *  - заявку можно отправить только тренеру из каталога (карточка одобрена, размещение оплачено),
 *    у которого есть свободное место;
 *  - заявок разным тренерам может быть несколько, текущий тренер — один: когда одно
 *    сотрудничество становится активным, остальные заявки клиента отменяются;
 *  - активное сотрудничество = строка coach_clients (тренер видит клиента и ведёт план);
 *  - месячный тариф действует до current_period_end, затем runEngagementMaintenance завершает
 *    сотрудничество; чтобы продолжить, клиент отправляет новую заявку;
 *  - завершение убирает строку coach_clients, история и отзыв остаются.
 */
const OPEN_STATUSES = ["requested", "pending_payment", "active", "paused", "disputed"];
const CURRENT_STATUSES = ["active", "paused", "disputed"];
const MESSAGE_MAX = 1000;
const MONTH_DAYS = 30;
/** За сколько дней до конца оплаченного периода напоминать клиенту. */
const REMINDER_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_LABELS = {
  requested: "Ждёт ответа",
  pending_payment: "Ожидает оплаты",
  active: "Активно",
  paused: "На паузе",
  completed: "Завершено",
  canceled: "Отменено",
  rejected: "Отклонено",
  disputed: "Спор",
};

/** Тренер видит те же статусы со своей стороны. */
const COACH_STATUS_LABELS = { requested: "Новая заявка", pending_payment: "Ждёт оплаты" };

function fullName(user) {
  return [user?.first_name, user?.last_name].filter(Boolean).join(" ").trim() || user?.email || "";
}

function formatMoney(cents, currency = "byn") {
  const value = cents / 100;
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2);
  return `${text} ${String(currency).toUpperCase()}`;
}

function mapEngagement(e, viewer) {
  const review = e.review
    ? { id: Number(e.review.id), rating: e.review.rating, text: e.review.text || "", isHidden: e.review.is_hidden }
    : null;
  const isClient = viewer === "client";
  const reviewBlocked = isClient ? reviewsService.reviewBlockReason(e) : null;
  return {
    id: Number(e.id),
    status: e.status,
    statusLabel: (!isClient && COACH_STATUS_LABELS[e.status]) || STATUS_LABELS[e.status] || e.status,
    coach: e.coach?.user
      ? {
          id: Number(e.coach_id),
          name: fullName(e.coach.user),
          photoUrl: e.coach.photo_url || null,
          headline: e.coach.headline || "",
        }
      : { id: Number(e.coach_id) },
    client: e.client
      ? { id: Number(e.client_id), name: fullName(e.client), email: e.client.email }
      : { id: Number(e.client_id) },
    offer: {
      id: e.offer_id != null ? Number(e.offer_id) : null,
      title: e.offer_title_snapshot,
      priceCents: e.price_cents_snapshot,
      currency: e.currency_snapshot,
      billingPeriod: e.billing_period_snapshot,
      includesTraining: e.includes_training_snapshot,
      includesNutrition: e.includes_nutrition_snapshot,
      includesChat: e.includes_chat_snapshot,
    },
    clientMessage: e.client_message || "",
    coachResponse: e.coach_response || "",
    requestedAt: e.requested_at,
    acceptedAt: e.accepted_at,
    startedAt: e.started_at,
    currentPeriodEnd: e.current_period_end,
    endedAt: e.ended_at,
    endReason: e.end_reason || "",
    review,
    canReview: isClient ? !review && !reviewBlocked : false,
    reviewBlockedReason: isClient && !review ? reviewBlocked : null,
    canEditReview: isClient && Boolean(review),
  };
}

const ENGAGEMENT_INCLUDE = {
  coach: { select: { photo_url: true, headline: true, user: { select: { first_name: true, last_name: true, email: true } } } },
  client: { select: { first_name: true, last_name: true, email: true } },
  review: { select: { id: true, rating: true, text: true, is_hidden: true } },
};

async function loadEngagement(id) {
  return prisma.coach_engagements.findUnique({ where: { id: toId(id) }, include: ENGAGEMENT_INCLUDE });
}

async function loadForClient(actor, id) {
  const e = await loadEngagement(id);
  if (!e || String(e.client_id) !== String(actor.id)) throw httpError(404, "Сотрудничество не найдено");
  return e;
}

async function loadForCoach(actor, id) {
  const e = await loadEngagement(id);
  if (!e || String(e.coach_id) !== String(actor.id)) throw httpError(404, "Заявка не найдена");
  return e;
}

/** Тренер есть в каталоге: карточка одобрена, размещение оплачено, аккаунт активен. */
async function assertCoachListed(coachId) {
  const profile = await prisma.coach_profiles.findUnique({
    where: { user_id: toId(coachId) },
    select: {
      moderation_status: true,
      user: { select: { is_active: true, user_roles: { select: { role: { select: { code: true } } } } } },
    },
  });
  const sub = await prisma.coach_platform_subscriptions.findFirst({
    where: { coach_id: toId(coachId), status: "active", current_period_end: { gt: new Date() } },
    select: { id: true },
  });
  const isCoach = profile?.user?.user_roles.some((link) => link.role.code === "COACH");
  if (!isCoach || profile.moderation_status !== "approved" || !profile.user?.is_active || !sub) {
    throw httpError(409, "Тренер сейчас не принимает заявки через каталог");
  }
}

function parseMessage(value) {
  const text = String(value ?? "").trim();
  if (text.length > MESSAGE_MAX) throw httpError(400, `Сообщение должно быть не длиннее ${MESSAGE_MAX} символов`, { field: "message" });
  return text || null;
}

// ---------------------------------------------------------------------------
// Клиент
// ---------------------------------------------------------------------------

async function requestEngagement(actor, body = {}) {
  if (!(actor.roles || []).includes("CLIENT")) throw httpError(403, "Заявку тренеру отправляет клиент");
  const coachId = toId(body.coachId);
  if (String(coachId) === String(actor.id)) throw httpError(400, "Нельзя отправить заявку самому себе");
  await assertCoachListed(coachId);

  const offer = await prisma.coach_offers.findUnique({ where: { id: toId(body.offerId) } });
  if (!offer || offer.coach_id !== coachId || !offer.is_active) {
    throw httpError(400, "Тариф не найден. Выберите другой", { field: "offerId" });
  }

  const current = await prisma.coach_engagements.findFirst({
    where: { client_id: toId(actor.id), status: { in: CURRENT_STATUSES } },
    select: { coach_id: true },
  });
  if (current && current.coach_id === coachId) {
    throw httpError(409, "Вы уже занимаетесь с этим тренером");
  }

  await coachCapacityService.assertHasSlot(coachId);

  let created;
  try {
    created = await prisma.coach_engagements.create({
      data: {
        client_id: toId(actor.id),
        coach_id: coachId,
        offer_id: offer.id,
        status: "requested",
        offer_title_snapshot: offer.title,
        price_cents_snapshot: offer.price_cents,
        currency_snapshot: offer.currency,
        billing_period_snapshot: offer.billing_period,
        includes_training_snapshot: offer.includes_training,
        includes_nutrition_snapshot: offer.includes_nutrition,
        includes_chat_snapshot: offer.includes_chat,
        client_message: parseMessage(body.message),
      },
      include: ENGAGEMENT_INCLUDE,
    });
  } catch (error) {
    if (error.code === "P2002") throw httpError(409, "Вы уже отправили заявку этому тренеру. Дождитесь ответа");
    throw error;
  }

  await notificationsService.notifyUserSafe(
    coachId,
    `Новая заявка: ${fullName(created.client)}, тариф «${offer.title}». Ответьте в разделе «Клиенты».`
  );
  return mapEngagement(created, "client");
}

async function listMine(actor) {
  const rows = await prisma.coach_engagements.findMany({
    where: { client_id: toId(actor.id) },
    include: ENGAGEMENT_INCLUDE,
    orderBy: [{ updated_at: "desc" }, { id: "desc" }],
    take: 50,
  });
  return rows.map((e) => mapEngagement(e, "client"));
}

async function cancelByClient(actor, id) {
  const e = await loadForClient(actor, id);
  if (!["requested", "pending_payment"].includes(e.status)) {
    throw httpError(409, "Отменить можно только заявку, которая ещё не началась");
  }
  const updated = await prisma.coach_engagements.update({
    where: { id: e.id },
    data: { status: "canceled", ended_at: new Date(), end_reason: "Клиент отменил заявку", updated_at: new Date() },
    include: ENGAGEMENT_INCLUDE,
  });
  await prisma.payments.updateMany({
    where: { engagement_id: e.id, status: "pending" },
    data: { status: "canceled", updated_at: new Date() },
  });
  await notificationsService.notifyUserSafe(e.coach_id, `Заявка отменена: ${fullName(e.client)}, тариф «${e.offer_title_snapshot}».`);
  return mapEngagement(updated, "client");
}

/** Выставляет счёт за сотрудничество и возвращает токен учебной кассы. */
async function startPayment(actor, id) {
  const e = await loadForClient(actor, id);
  if (e.status !== "pending_payment") throw httpError(409, "Счёт можно оплатить после того, как тренер примет заявку");
  await coachCapacityService.assertHasSlot(e.coach_id);

  const provider = getActiveProvider();
  await prisma.payments.updateMany({
    where: { engagement_id: e.id, status: "pending" },
    data: { status: "canceled", updated_at: new Date() },
  });
  const { providerPaymentId } = provider.createCheckout();
  const payment = await prisma.payments.create({
    data: {
      user_id: toId(actor.id),
      kind: "coach_offer",
      provider: provider.code,
      provider_payment_id: providerPaymentId,
      payee_coach_id: e.coach_id,
      engagement_id: e.id,
      amount_cents: e.price_cents_snapshot,
      currency: e.currency_snapshot,
      product_code: `engagement_${e.id}`,
      product_name: `Тренер ${fullName(e.coach.user)}: ${e.offer_title_snapshot}`,
      status: "pending",
    },
  });
  return { paymentId: Number(payment.id), checkoutToken: providerPaymentId, provider: provider.code };
}

// ---------------------------------------------------------------------------
// Активация (общая для оплаты и бесплатного тарифа)
// ---------------------------------------------------------------------------

/**
 * Делает сотрудничество активным: клиент закрепляется за тренером (с учётом лимита),
 * прежний тренер (если был) и остальные открытые заявки клиента закрываются.
 * Вызывается внутри транзакции оплаты или после принятия бесплатной заявки.
 */
async function activateInTx(tx, engagement, now = new Date()) {
  const locked = await tx.$queryRaw`
    SELECT client_limit FROM coach_profiles WHERE user_id = ${engagement.coach_id} FOR UPDATE
  `;
  const limit = locked[0]?.client_limit ?? 10;
  const activeClients = await tx.coach_clients.count({ where: { coach_id: engagement.coach_id } });
  const alreadyHere = await tx.coach_clients.findFirst({
    where: { client_id: engagement.client_id, coach_id: engagement.coach_id },
  });
  if (!alreadyHere && activeClients >= limit) {
    throw httpError(409, "У тренера не осталось мест. Деньги не списаны", { code: "COACH_BUSY" });
  }

  // Прежнее сотрудничество клиента с другим тренером завершается.
  const previous = await tx.coach_engagements.findMany({
    where: { client_id: engagement.client_id, status: { in: CURRENT_STATUSES }, id: { not: engagement.id } },
    select: { id: true, coach_id: true },
  });
  if (previous.length) {
    await tx.coach_engagements.updateMany({
      where: { id: { in: previous.map((p) => p.id) } },
      data: { status: "completed", ended_at: now, end_reason: "Клиент перешёл к другому тренеру", updated_at: now },
    });
  }
  // Остальные заявки клиента больше не нужны.
  const otherOpen = await tx.coach_engagements.findMany({
    where: { client_id: engagement.client_id, status: { in: ["requested", "pending_payment"] }, id: { not: engagement.id } },
    select: { id: true, coach_id: true },
  });
  if (otherOpen.length) {
    await tx.coach_engagements.updateMany({
      where: { id: { in: otherOpen.map((p) => p.id) } },
      data: { status: "canceled", ended_at: now, end_reason: "Клиент выбрал другого тренера", updated_at: now },
    });
  }

  await tx.coach_clients.upsert({
    where: { client_id: engagement.client_id },
    create: { coach_id: engagement.coach_id, client_id: engagement.client_id, assigned_at: now },
    update: { coach_id: engagement.coach_id, assigned_at: now },
  });

  const periodEnd = engagement.billing_period_snapshot === "month" ? new Date(now.getTime() + MONTH_DAYS * DAY_MS) : null;
  const activated = await tx.coach_engagements.update({
    where: { id: engagement.id },
    data: { status: "active", started_at: now, current_period_end: periodEnd, updated_at: now },
  });
  return { activated, previousCoachIds: previous.map((p) => p.coach_id), canceledCoachIds: otherOpen.map((p) => p.coach_id) };
}

async function notifyActivated(engagement, { previousCoachIds = [], canceledCoachIds = [] }) {
  const clientName = fullName(engagement.client);
  await notificationsService.notifyUserSafe(
    engagement.coach_id,
    `Новый клиент: ${clientName}, тариф «${engagement.offer_title_snapshot}». Составьте план в разделе «Клиенты».`
  );
  await notificationsService.notifyUserSafe(
    engagement.client_id,
    `Ваш тренер: ${fullName(engagement.coach.user)}. План появится на главной, когда будет готов.`
  );
  for (const coachId of previousCoachIds) {
    await notificationsService.notifyUserSafe(coachId, `Сотрудничество завершено: у клиента ${clientName} теперь другой тренер.`);
  }
  for (const coachId of canceledCoachIds) {
    await notificationsService.notifyUserSafe(coachId, `Заявка отменена: у клиента ${clientName} теперь другой тренер.`);
  }
}

/** Зачисление оплаты из учебной кассы (payment.kind = coach_offer). */
async function settlePayment(paymentId, now = new Date()) {
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      const { count } = await tx.payments.updateMany({
        where: { id: toId(paymentId), status: "pending", kind: "coach_offer" },
        data: { status: "paid", paid_at: now, updated_at: now },
      });
      if (count !== 1) return null;
      const payment = await tx.payments.findUnique({ where: { id: toId(paymentId) } });
      const engagement = await tx.coach_engagements.findUnique({ where: { id: payment.engagement_id } });
      if (!engagement || engagement.status !== "pending_payment") {
        throw httpError(409, "Заявка уже закрыта. Деньги не списаны");
      }
      return activateInTx(tx, engagement, now);
    });
  } catch (error) {
    // Транзакция откатилась: счёт остался pending — закрываем его, чтобы не висел.
    await prisma.payments.updateMany({
      where: { id: toId(paymentId), status: "pending" },
      data: { status: "failed", updated_at: new Date() },
    });
    throw error;
  }
  if (!result) return null;
  const full = await loadEngagement(result.activated.id);
  await notifyActivated(full, result);
  return mapEngagement(full, "client");
}

// ---------------------------------------------------------------------------
// Тренер
// ---------------------------------------------------------------------------

async function listForCoach(actor, { status } = {}) {
  const where = { coach_id: toId(actor.id) };
  if (status === "open") where.status = { in: ["requested", "pending_payment"] };
  else if (status === "current") where.status = { in: CURRENT_STATUSES };
  else if (status === "history") where.status = { in: ["completed", "canceled", "rejected"] };
  const rows = await prisma.coach_engagements.findMany({
    where,
    include: ENGAGEMENT_INCLUDE,
    orderBy: [{ requested_at: "asc" }, { id: "asc" }],
    take: 100,
  });
  return rows.map((e) => mapEngagement(e, "coach"));
}

async function acceptByCoach(actor, id, body = {}) {
  const e = await loadForCoach(actor, id);
  if (e.status !== "requested") throw httpError(409, "Заявка уже обработана");
  await coachCapacityService.assertHasSlot(e.coach_id);
  const response = parseMessage(body.message);
  const now = new Date();

  if (e.price_cents_snapshot > 0) {
    const updated = await prisma.coach_engagements.update({
      where: { id: e.id },
      data: { status: "pending_payment", accepted_at: now, coach_response: response, updated_at: now },
      include: ENGAGEMENT_INCLUDE,
    });
    await notificationsService.notifyUserSafe(
      e.client_id,
      `Заявка принята, тренер ${fullName(e.coach.user)}. Оплатите ${formatMoney(e.price_cents_snapshot, e.currency_snapshot)} в разделе «Тренеры», чтобы начать.`
    );
    return mapEngagement(updated, "coach");
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.coach_engagements.update({
      where: { id: e.id },
      data: { accepted_at: now, coach_response: response, status: "pending_payment" },
    });
    return activateInTx(tx, { ...e, status: "pending_payment" }, now);
  });
  const full = await loadEngagement(e.id);
  await notifyActivated(full, result);
  return mapEngagement(full, "coach");
}

async function rejectByCoach(actor, id, body = {}) {
  const e = await loadForCoach(actor, id);
  if (e.status !== "requested") throw httpError(409, "Заявка уже обработана");
  const reason = String(body.reason ?? "").trim();
  if (reason.length < 5) throw httpError(400, "Напишите причину, хотя бы 5 символов", { field: "reason" });
  if (reason.length > MESSAGE_MAX) throw httpError(400, `Причина должна быть не длиннее ${MESSAGE_MAX} символов`, { field: "reason" });
  const now = new Date();
  const updated = await prisma.coach_engagements.update({
    where: { id: e.id },
    data: { status: "rejected", coach_response: reason, ended_at: now, end_reason: reason, updated_at: now },
    include: ENGAGEMENT_INCLUDE,
  });
  await notificationsService.notifyUserSafe(
    e.client_id,
    `Заявка отклонена, тренер ${fullName(e.coach.user)}: «${reason}». Посмотрите других тренеров в каталоге.`
  );
  return mapEngagement(updated, "coach");
}

// ---------------------------------------------------------------------------
// Завершение (любая сторона)
// ---------------------------------------------------------------------------

async function endEngagement(actor, id, body = {}) {
  const e = await loadEngagement(id);
  const isClient = e && String(e.client_id) === String(actor.id);
  const isCoach = e && String(e.coach_id) === String(actor.id);
  if (!e || (!isClient && !isCoach)) throw httpError(404, "Сотрудничество не найдено");
  if (!["active", "paused"].includes(e.status)) throw httpError(409, "Завершить можно только текущее сотрудничество");
  const reason = String(body.reason ?? "").trim().slice(0, MESSAGE_MAX) || (isClient ? "Клиент завершил сотрудничество" : "Тренер завершил сотрудничество");
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.coach_engagements.update({
      where: { id: e.id },
      data: { status: "completed", ended_at: now, end_reason: reason, updated_at: now },
    });
    await tx.coach_clients.deleteMany({ where: { client_id: e.client_id, coach_id: e.coach_id } });
  });
  if (isClient) {
    await notificationsService.notifyUserSafe(e.coach_id, `Сотрудничество завершено, клиент ${fullName(e.client)}: «${reason}».`);
  } else {
    await notificationsService.notifyUserSafe(
      e.client_id,
      `Сотрудничество завершено, тренер ${fullName(e.coach.user)}: «${reason}». Вы можете оставить отзыв.`
    );
  }
  const full = await loadEngagement(e.id);
  return mapEngagement(full, isClient ? "client" : "coach");
}

/**
 * Назначение администратором (разбор спора, перенос старых данных): создаёт активное
 * сотрудничество без оплаты, чтобы у клиента была история и право на отзыв.
 */
async function ensureActiveForAdminAssignment(coachId, clientId) {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const existing = await tx.coach_engagements.findFirst({
      where: { client_id: toId(clientId), coach_id: toId(coachId), status: { in: CURRENT_STATUSES } },
    });
    if (existing) return;
    await tx.coach_engagements.updateMany({
      where: { client_id: toId(clientId), status: { in: CURRENT_STATUSES } },
      data: { status: "completed", ended_at: now, end_reason: "Тренер заменён администратором", updated_at: now },
    });
    await tx.coach_engagements.updateMany({
      where: { client_id: toId(clientId), coach_id: toId(coachId), status: { in: ["requested", "pending_payment"] } },
      data: { status: "canceled", ended_at: now, end_reason: "Назначено администратором", updated_at: now },
    });
    await tx.coach_engagements.create({
      data: {
        client_id: toId(clientId),
        coach_id: toId(coachId),
        status: "active",
        offer_title_snapshot: "Сопровождение (назначено администратором)",
        price_cents_snapshot: 0,
        currency_snapshot: "byn",
        billing_period_snapshot: "month",
        includes_training_snapshot: true,
        includes_nutrition_snapshot: false,
        includes_chat_snapshot: true,
        requested_at: now,
        accepted_at: now,
        started_at: now,
      },
    });
  });
}

/** Пользователь перестал быть тренером или клиентом (side): закрывает всё, что он вёл в этой роли. */
async function closeAllForUser(userId, side) {
  const isCoach = side === "coach";
  const own = isCoach ? { coach_id: toId(userId) } : { client_id: toId(userId) };
  const reason = isCoach ? "Тренер больше не работает в сервисе" : "Пользователь больше не клиент";
  const now = new Date();
  const open = await prisma.$transaction(async (tx) => {
    const rows = await tx.coach_engagements.findMany({
      where: { ...own, status: { in: OPEN_STATUSES } },
      include: ENGAGEMENT_INCLUDE,
    });
    const close = (statuses, status) =>
      tx.coach_engagements.updateMany({
        where: { ...own, status: { in: statuses } },
        data: { status, ended_at: now, end_reason: reason, updated_at: now },
      });
    await close(CURRENT_STATUSES, "completed");
    await close(["requested", "pending_payment"], "canceled");
    await tx.payments.updateMany({
      where: { engagement_id: { in: rows.map((e) => e.id) }, status: "pending" },
      data: { status: "canceled", updated_at: now },
    });
    await tx.coach_clients.deleteMany({ where: own });
    return rows;
  });
  for (const e of open) {
    const what = CURRENT_STATUSES.includes(e.status) ? "Сотрудничество завершено" : "Заявка отменена";
    await notificationsService.notifyUserSafe(
      isCoach ? e.client_id : e.coach_id,
      isCoach
        ? `${what}: тренер ${fullName(e.coach.user)} больше не работает в сервисе. Посмотрите других тренеров в каталоге.`
        : `${what}: ${fullName(e.client)} больше не клиент сервиса.`
    );
  }
}

/** Фоновая задача: завершает сотрудничества с истёкшим периодом и напоминает о скором окончании. */
async function runEngagementMaintenance(now = new Date()) {
  const ACTIVE = { in: ["active", "paused"] };
  const due = await prisma.coach_engagements.findMany({
    where: { status: ACTIVE, current_period_end: { lte: now } },
    include: ENGAGEMENT_INCLUDE,
  });
  let expired = 0;
  for (const e of due) {
    const closed = await prisma.$transaction(async (tx) => {
      // Условие повторяется: клиент или тренер могли завершить сотрудничество после выборки.
      const { count } = await tx.coach_engagements.updateMany({
        where: { id: e.id, status: ACTIVE, current_period_end: { lte: now } },
        data: { status: "completed", ended_at: now, end_reason: "Закончился оплаченный период", updated_at: now },
      });
      if (count) await tx.coach_clients.deleteMany({ where: { client_id: e.client_id, coach_id: e.coach_id } });
      return count > 0;
    });
    if (!closed) continue;
    expired += 1;
    await notificationsService.notifyUserSafe(
      e.client_id,
      `Оплаченный период закончился, тренер ${fullName(e.coach.user)}. Чтобы продолжить, отправьте новую заявку в разделе «Тренеры».`
    );
    await notificationsService.notifyUserSafe(
      e.coach_id,
      `Оплаченный период закончился: ${fullName(e.client)}. Сотрудничество завершено.`
    );
  }

  const soon = await prisma.coach_engagements.findMany({
    where: {
      status: ACTIVE,
      reminder_sent_at: null,
      current_period_end: { gt: now, lte: new Date(now.getTime() + REMINDER_DAYS * DAY_MS) },
    },
    include: ENGAGEMENT_INCLUDE,
  });
  for (const e of soon) {
    await prisma.coach_engagements.update({ where: { id: e.id }, data: { reminder_sent_at: now } });
    await notificationsService.notifyUserSafe(
      e.client_id,
      `Оплаченный период с тренером ${fullName(e.coach.user)} закончится ${formatDateRu(e.current_period_end)}. После этого отправьте новую заявку, чтобы продолжить.`
    );
  }
  return { expired, reminded: soon.length };
}

/** Что входит в текущее сотрудничество клиента (чат, питание) — для доступа к функциям. */
async function getCurrentFeatures(clientId) {
  const e = await prisma.coach_engagements.findFirst({
    where: { client_id: toId(clientId), status: { in: ["active", "paused"] } },
    select: { includes_training_snapshot: true, includes_chat_snapshot: true, includes_nutrition_snapshot: true, coach_id: true },
  });
  if (!e) return null;
  return {
    training: e.includes_training_snapshot,
    chat: e.includes_chat_snapshot,
    nutrition: e.includes_nutrition_snapshot,
    coachId: Number(e.coach_id),
  };
}

/** Состояние клиента относительно конкретного тренера — для страницы тренера в каталоге. */
async function getViewerStateForCoach(clientId, coachId) {
  const rows = await prisma.coach_engagements.findMany({
    where: { client_id: toId(clientId) },
    include: ENGAGEMENT_INCLUDE,
    orderBy: [{ updated_at: "desc" }],
    take: 20,
  });
  const withCoach = rows.filter((e) => String(e.coach_id) === String(coachId));
  const open = withCoach.find((e) => OPEN_STATUSES.includes(e.status));
  const reviewable = withCoach.find((e) => !e.review && !reviewsService.reviewBlockReason(e));
  const current = rows.find((e) => CURRENT_STATUSES.includes(e.status));
  return {
    openEngagement: open ? mapEngagement(open, "client") : null,
    reviewableEngagement: reviewable ? mapEngagement(reviewable, "client") : null,
    wasClient: withCoach.some((e) => e.started_at),
    hasOtherCoach: Boolean(current && String(current.coach_id) !== String(coachId)),
  };
}

module.exports = {
  STATUS_LABELS,
  requestEngagement,
  listMine,
  cancelByClient,
  startPayment,
  settlePayment,
  listForCoach,
  acceptByCoach,
  rejectByCoach,
  endEngagement,
  ensureActiveForAdminAssignment,
  closeAllForUser,
  runEngagementMaintenance,
  getCurrentFeatures,
  getViewerStateForCoach,
};
