const { prisma, toId } = require("../db/prisma");
const coachListingRepository = require("../repositories/coachListingRepository");
const notificationsService = require("./notificationsService");
const {
  getActiveProvider,
  isMockEnabled,
  MOCK_CHECKOUT_TTL_MINUTES,
} = require("./paymentProviders");

/** За сколько дней до конца периода напоминать тренеру о продлении. */
const REMINDER_DAYS = 3;

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function formatDateRu(date) {
  return new Date(date).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

function mapPlan(plan) {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description || "",
    priceCents: plan.price_cents,
    currency: plan.currency,
    periodDays: plan.period_days,
    catalogPriority: plan.catalog_priority,
    hasBadge: plan.has_badge,
  };
}

function mapSubscription(sub, now = new Date()) {
  if (!sub) return null;
  const end = sub.current_period_end;
  return {
    id: Number(sub.id),
    status: sub.status,
    plan: sub.plan ? mapPlan(sub.plan) : null,
    periodStart: sub.current_period_start,
    periodEnd: end,
    daysLeft: Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))),
    isActive: sub.status === "active" && end > now,
  };
}

function mapPayment(p) {
  return {
    id: Number(p.id),
    productCode: p.product_code,
    productName: p.product_name,
    amountCents: p.amount_cents,
    currency: p.currency,
    status: p.status,
    provider: p.provider,
    createdAt: p.created_at,
    paidAt: p.paid_at,
  };
}

async function getCoachState(coachId) {
  const card = await prisma.coach_profiles.findUnique({
    where: { user_id: toId(coachId) },
    select: { moderation_status: true, user: { select: { is_active: true } } },
  });
  if (!card) throw httpError(404, "Карточка тренера не найдена");
  return { moderationStatus: card.moderation_status, isActive: card.user?.is_active !== false };
}

/** Экран «Размещение»: тарифы, текущая подписка, виден ли тренер в каталоге и почему. */
async function getMyListing(actor) {
  const coachId = actor.id;
  const now = new Date();
  const [state, plans, current, payments] = await Promise.all([
    getCoachState(coachId),
    coachListingRepository.listActivePlans(),
    coachListingRepository.getCurrentSubscription(coachId),
    coachListingRepository.listListingPayments(coachId),
  ]);
  const subscription = mapSubscription(current, now);
  const approved = state.moderationStatus === "approved";

  let hiddenReason = null;
  if (!approved) {
    hiddenReason =
      state.moderationStatus === "blocked"
        ? "Карточка заблокирована администратором"
        : "Карточка ещё не одобрена модератором";
  } else if (!subscription?.isActive) {
    hiddenReason = "Нет оплаченного размещения";
  }

  return {
    plans: plans.map(mapPlan),
    subscription,
    moderationStatus: state.moderationStatus,
    canPurchase: approved,
    visibleInCatalog: !hiddenReason && state.isActive,
    hiddenReason,
    payments: payments.map(mapPayment),
    checkoutAvailable: isMockEnabled(),
  };
}

/** Выставляет счёт на размещение и возвращает данные для учебной кассы. */
async function startCheckout(actor, body) {
  const planCode = String(body?.planCode || "").trim();
  if (!planCode) throw httpError(400, "Выберите тариф");
  const state = await getCoachState(actor.id);
  if (state.moderationStatus !== "approved") {
    throw httpError(409, "Оплатить размещение можно после одобрения карточки модератором");
  }
  const plan = await coachListingRepository.findActivePlanByCode(planCode);
  if (!plan) throw httpError(400, "Тариф не найден или больше не доступен");

  const provider = getActiveProvider();
  await coachListingRepository.cancelPendingListingPayments(actor.id);
  const { providerPaymentId } = provider.createCheckout();
  const payment = await coachListingRepository.createPendingListingPayment({
    coachId: actor.id,
    plan,
    provider: provider.code,
    providerPaymentId,
  });
  return {
    paymentId: Number(payment.id),
    checkoutToken: providerPaymentId,
    provider: provider.code,
  };
}

// --- Учебная касса (провайдер mock) ---------------------------------------------------------

const MOCK_OUTCOMES = {
  success: null, // зачисление
  decline: "failed", // «банк отклонил платёж»
  cancel: "canceled", // пользователь закрыл кассу
};

async function loadMockPayment(actor, token) {
  if (!isMockEnabled()) throw httpError(404, "Счёт не найден");
  const value = String(token || "");
  if (!/^[a-f0-9]{48}$/.test(value)) throw httpError(404, "Счёт не найден");
  const payment = await coachListingRepository.findPaymentByProviderId("mock", value);
  // Чужой счёт неотличим от несуществующего — не раскрываем, что токен верный.
  if (!payment || String(payment.user_id) !== String(actor.id)) throw httpError(404, "Счёт не найден");

  const ageMinutes = (Date.now() - payment.created_at.getTime()) / 60000;
  if (payment.status === "pending" && ageMinutes > MOCK_CHECKOUT_TTL_MINUTES) {
    await coachListingRepository.closePendingPayment(payment.id, "expired");
    payment.status = "expired";
  }
  return payment;
}

function mapCheckout(payment) {
  return {
    paymentId: Number(payment.id),
    status: payment.status,
    productName: payment.product_name,
    amountCents: payment.amount_cents,
    currency: payment.currency,
    payee: payment.kind === "coach_offer" ? "Тренер (через Fitness Guru)" : "Fitness Guru",
    kind: payment.kind,
    createdAt: payment.created_at,
    expiresInMinutes: MOCK_CHECKOUT_TTL_MINUTES,
  };
}

async function getMockCheckout(actor, token) {
  return mapCheckout(await loadMockPayment(actor, token));
}

async function completeMockCheckout(actor, token, body) {
  const outcome = String(body?.outcome || "");
  if (!Object.prototype.hasOwnProperty.call(MOCK_OUTCOMES, outcome)) {
    throw httpError(400, "Неизвестный результат оплаты");
  }
  const payment = await loadMockPayment(actor, token);
  if (payment.status !== "pending") {
    throw httpError(409, payment.status === "expired" ? "Счёт просрочен — оформите оплату заново" : "Счёт уже закрыт");
  }

  if (outcome !== "success") {
    await coachListingRepository.closePendingPayment(payment.id, MOCK_OUTCOMES[outcome]);
    return { ...mapCheckout({ ...payment, status: MOCK_OUTCOMES[outcome] }), subscription: null };
  }

  // Оплата тренеру по его тарифу (клиент → тренер): зачисление запускает сотрудничество.
  if (payment.kind === "coach_offer") {
    const engagement = await require("./engagementsService").settlePayment(payment.id);
    if (!engagement) throw httpError(409, "Счёт уже закрыт");
    return { ...mapCheckout({ ...payment, status: "paid" }), subscription: null, engagement };
  }

  const subscription = await coachListingRepository.settleListingPayment(payment.id);
  if (!subscription) throw httpError(409, "Счёт уже закрыт");
  await notificationsService.notifyUserSafe(
    actor.id,
    `Оплата прошла: «${subscription.plan.name}» до ${formatDateRu(subscription.current_period_end)}. Карточка видна в каталоге.`
  );
  return { ...mapCheckout({ ...payment, status: "paid" }), subscription: mapSubscription(subscription) };
}

// --- Фоновая задача ---------------------------------------------------------------------------

/** Закрывает истёкшие подписки, напоминает о скором окончании, гасит брошенные счета. */
async function runListingMaintenance(now = new Date()) {
  const expired = await coachListingRepository.expireDueSubscriptions(now);
  for (const sub of expired) {
    await notificationsService.notifyUserSafe(
      sub.coach_id,
      `Размещение «${sub.plan.name}» закончилось — карточка скрыта из каталога. Продлите его в разделе «Карточка» → «Размещение».`
    );
  }
  const reminders = await coachListingRepository.takeSubscriptionsForReminder(REMINDER_DAYS, now);
  for (const sub of reminders) {
    await notificationsService.notifyUserSafe(
      sub.coach_id,
      `Размещение «${sub.plan.name}» закончится ${formatDateRu(sub.current_period_end)}. Продлите его, чтобы остаться в каталоге.`
    );
  }
  const { count: stale } = await coachListingRepository.expireStalePendingPayments(MOCK_CHECKOUT_TTL_MINUTES, now);
  return { expired: expired.length, reminded: reminders.length, stalePayments: stale };
}

module.exports = {
  getMyListing,
  startCheckout,
  getMockCheckout,
  completeMockCheckout,
  runListingMaintenance,
  REMINDER_DAYS,
};
