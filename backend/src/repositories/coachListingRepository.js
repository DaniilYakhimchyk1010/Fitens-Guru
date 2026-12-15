const { prisma, toId } = require("../db/prisma");

/** Подписка, которая сейчас действует или ждёт продления (не больше одной — частичный уникальный индекс). */
const CURRENT_STATUSES = ["active", "past_due"];
const DAY_MS = 24 * 60 * 60 * 1000;

function listActivePlans() {
  return prisma.platform_plans.findMany({
    where: { is_active: true },
    orderBy: [{ sort_order: "asc" }, { id: "asc" }],
  });
}

function findActivePlanByCode(code) {
  return prisma.platform_plans.findFirst({ where: { code, is_active: true } });
}

function getCurrentSubscription(coachId, db = prisma) {
  return db.coach_platform_subscriptions.findFirst({
    where: { coach_id: toId(coachId), status: { in: CURRENT_STATUSES } },
    include: { plan: true },
  });
}

function listListingPayments(coachId, limit = 20) {
  return prisma.payments.findMany({
    where: { user_id: toId(coachId), kind: "platform_subscription" },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: limit,
  });
}

/** Отменяет брошенные неоплаченные счета пользователя, чтобы в истории не копились «ожидает оплаты». */
function cancelPendingListingPayments(coachId) {
  return prisma.payments.updateMany({
    where: { user_id: toId(coachId), kind: "platform_subscription", status: "pending" },
    data: { status: "canceled", updated_at: new Date() },
  });
}

function createPendingListingPayment({ coachId, plan, provider, providerPaymentId }) {
  return prisma.payments.create({
    data: {
      user_id: toId(coachId),
      kind: "platform_subscription",
      provider,
      provider_payment_id: providerPaymentId,
      amount_cents: plan.price_cents,
      currency: plan.currency,
      product_code: plan.code,
      product_name: `Размещение в каталоге: ${plan.name}`,
      status: "pending",
    },
  });
}

function findPaymentByProviderId(provider, providerPaymentId) {
  return prisma.payments.findUnique({
    where: {
      provider_provider_payment_id: { provider, provider_payment_id: providerPaymentId },
    },
  });
}

/** Закрывает неоплаченный счёт без оплаты: failed (отказ банка), canceled (ушёл с кассы), expired. */
async function closePendingPayment(paymentId, status) {
  const { count } = await prisma.payments.updateMany({
    where: { id: toId(paymentId), status: "pending" },
    data: { status, updated_at: new Date() },
  });
  return count === 1;
}

/**
 * Зачисляет оплату размещения: счёт → paid, подписка создаётся или продлевается. Всё в одной транзакции.
 *
 * Правила периода:
 *  - нет действующей подписки → период с текущего момента;
 *  - тот же тариф → новый период добавляется к концу текущего;
 *  - другой тариф → тариф меняется сразу, неиспользованные дни старого тарифа
 *    пересчитываются в дни нового пропорционально цене (ничего не сгорает).
 *
 * Возвращает подписку или null, если счёт уже не в статусе pending (повторное подтверждение).
 */
async function settleListingPayment(paymentId, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const id = toId(paymentId);
    const { count } = await tx.payments.updateMany({
      where: { id, status: "pending", kind: "platform_subscription" },
      data: { status: "paid", paid_at: now, updated_at: now },
    });
    if (count !== 1) return null;

    const payment = await tx.payments.findUnique({ where: { id } });
    const plan = await tx.platform_plans.findUnique({ where: { code: payment.product_code } });
    if (!plan) throw Object.assign(new Error("Тариф оплаты не найден"), { statusCode: 409 });
    const periodMs = plan.period_days * DAY_MS;

    let current = await getCurrentSubscription(payment.user_id, tx);
    if (current && current.current_period_end <= now) {
      // Период уже закончился, но фоновая задача ещё не успела его закрыть.
      await tx.coach_platform_subscriptions.update({
        where: { id: current.id },
        data: { status: "expired", updated_at: now },
      });
      current = null;
    }

    let subscription;
    if (!current) {
      subscription = await tx.coach_platform_subscriptions.create({
        data: {
          coach_id: payment.user_id,
          plan_id: plan.id,
          status: "active",
          current_period_start: now,
          current_period_end: new Date(now.getTime() + periodMs),
        },
      });
    } else if (current.plan_id === plan.id) {
      subscription = await tx.coach_platform_subscriptions.update({
        where: { id: current.id },
        data: {
          status: "active",
          current_period_end: new Date(current.current_period_end.getTime() + periodMs),
          reminder_sent_at: null,
          updated_at: now,
        },
      });
    } else {
      const remainingMs = current.current_period_end.getTime() - now.getTime();
      const creditMs = Math.floor((remainingMs * current.plan.price_cents) / plan.price_cents);
      subscription = await tx.coach_platform_subscriptions.update({
        where: { id: current.id },
        data: {
          plan_id: plan.id,
          status: "active",
          current_period_start: now,
          current_period_end: new Date(now.getTime() + periodMs + creditMs),
          reminder_sent_at: null,
          updated_at: now,
        },
      });
    }

    await tx.payments.update({
      where: { id },
      data: { coach_subscription_id: subscription.id },
    });
    return tx.coach_platform_subscriptions.findUnique({
      where: { id: subscription.id },
      include: { plan: true },
    });
  });
}

/** Закрывает подписки с истёкшим периодом. Возвращает закрытые (для уведомлений). */
async function expireDueSubscriptions(now = new Date()) {
  const due = await prisma.coach_platform_subscriptions.findMany({
    where: { status: { in: CURRENT_STATUSES }, current_period_end: { lte: now } },
    include: { plan: true },
  });
  if (!due.length) return [];
  const { count } = await prisma.coach_platform_subscriptions.updateMany({
    where: { id: { in: due.map((s) => s.id) }, current_period_end: { lte: now } },
    data: { status: "expired", updated_at: now },
  });
  return count ? due : [];
}

/** Подписки, которые закончатся в ближайшие `days` дней и о которых ещё не напоминали. Помечает их. */
async function takeSubscriptionsForReminder(days, now = new Date()) {
  const until = new Date(now.getTime() + days * DAY_MS);
  const due = await prisma.coach_platform_subscriptions.findMany({
    where: {
      status: "active",
      reminder_sent_at: null,
      current_period_end: { gt: now, lte: until },
    },
    include: { plan: true },
  });
  if (!due.length) return [];
  await prisma.coach_platform_subscriptions.updateMany({
    where: { id: { in: due.map((s) => s.id) }, reminder_sent_at: null },
    data: { reminder_sent_at: now },
  });
  return due;
}

/** Неоплаченные счета старше `minutes` минут → expired. */
function expireStalePendingPayments(minutes, now = new Date()) {
  return prisma.payments.updateMany({
    where: {
      status: "pending",
      provider: "mock",
      created_at: { lt: new Date(now.getTime() - minutes * 60 * 1000) },
    },
    data: { status: "expired", updated_at: now },
  });
}

module.exports = {
  listActivePlans,
  findActivePlanByCode,
  getCurrentSubscription,
  listListingPayments,
  cancelPendingListingPayments,
  createPendingListingPayment,
  findPaymentByProviderId,
  closePendingPayment,
  settleListingPayment,
  expireDueSubscriptions,
  takeSubscriptionsForReminder,
  expireStalePendingPayments,
};
