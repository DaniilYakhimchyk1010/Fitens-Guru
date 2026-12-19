const { prisma, toId } = require("../db/prisma");
const moderationService = require("./moderationService");
const httpError = require("../utils/httpError");

/**
 * Тарифная сетка тренера (coach_offers). Каждый тренер сам ведёт свои тарифы:
 * клиент выбирает тариф на странице тренера в каталоге и отправляет заявку.
 * Цена и состав копируются в сотрудничество (snapshot), поэтому правка тарифа
 * не меняет уже начатое сотрудничество.
 */
const LIMITS = { title: 150, description: 1000, maxActive: 6 };
const BILLING_PERIODS = ["month", "one_time"];

function mapOffer(o) {
  return {
    id: Number(o.id),
    title: o.title,
    description: o.description || "",
    priceCents: o.price_cents,
    currency: o.currency,
    billingPeriod: o.billing_period,
    durationWeeks: o.duration_weeks,
    sessionsPerWeek: o.sessions_per_week,
    includesTraining: o.includes_training,
    includesNutrition: o.includes_nutrition,
    includesChat: o.includes_chat,
    isActive: o.is_active,
    sortOrder: o.sort_order,
  };
}

/** Цена приходит в рублях строкой («45», «45.50», «45,5») → копейки. */
function parsePrice(value) {
  const raw = String(value ?? "").trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) throw httpError(400, "Укажите цену числом, например 45 или 45,50", { field: "price" });
  const cents = Math.round(Number(raw) * 100);
  if (cents <= 0) throw httpError(400, "Цена должна быть больше нуля", { field: "price" });
  if (cents > 10000000) throw httpError(400, "Цена не больше 100 000 BYN", { field: "price" });
  return cents;
}

function optionalInt(value, field, min, max, label) {
  if (value === undefined || value === null || String(value).trim() === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw httpError(400, `${label}: целое число от ${min} до ${max}`, { field });
  }
  return n;
}

function parseOffer(body = {}) {
  const title = String(body.title ?? "").trim();
  if (title.length < 3) throw httpError(400, "Название тарифа должно быть не короче 3 символов", { field: "title" });
  if (title.length > LIMITS.title) throw httpError(400, `Название тарифа должно быть не длиннее ${LIMITS.title} символов`, { field: "title" });
  const description = String(body.description ?? "").trim();
  if (description.length > LIMITS.description) {
    throw httpError(400, `Описание должно быть не длиннее ${LIMITS.description} символов`, { field: "description" });
  }
  const billingPeriod = BILLING_PERIODS.includes(body.billingPeriod) ? body.billingPeriod : "month";
  const includesTraining = body.includesTraining !== false;
  const includesNutrition = Boolean(body.includesNutrition);
  const includesChat = Boolean(body.includesChat);
  if (!includesTraining && !includesNutrition) {
    throw httpError(400, "Тариф должен включать тренировки или питание", { field: "includes" });
  }
  return {
    title,
    description: description || null,
    price_cents: parsePrice(body.price),
    billing_period: billingPeriod,
    duration_weeks: optionalInt(body.durationWeeks, "durationWeeks", 1, 104, "Длительность, недель"),
    sessions_per_week: optionalInt(body.sessionsPerWeek, "sessionsPerWeek", 1, 14, "Тренировок в неделю"),
    includes_training: includesTraining,
    includes_nutrition: includesNutrition,
    includes_chat: includesChat,
  };
}

/** У тарифов нет очереди на проверку, поэтому сомнительный текст тоже не сохраняется. */
function assertOfferText(data) {
  return moderationService.assertClean({ "Название": data.title, "Описание": data.description }, { strict: true });
}

async function assertCoachProfile(coachId) {
  const profile = await prisma.coach_profiles.findUnique({ where: { user_id: toId(coachId) }, select: { user_id: true } });
  if (!profile) throw httpError(404, "Сначала заполните карточку тренера");
}

async function listMyOffers(actor) {
  const rows = await prisma.coach_offers.findMany({
    where: { coach_id: toId(actor.id) },
    orderBy: [{ is_active: "desc" }, { sort_order: "asc" }, { price_cents: "asc" }, { id: "asc" }],
  });
  return rows.map(mapOffer);
}

async function createOffer(actor, body) {
  await assertCoachProfile(actor.id);
  const data = parseOffer(body);
  await assertOfferText(data);
  const activeCount = await prisma.coach_offers.count({ where: { coach_id: toId(actor.id), is_active: true } });
  if (activeCount >= LIMITS.maxActive) {
    throw httpError(409, `Можно держать не больше ${LIMITS.maxActive} активных тарифов. Скройте ненужный тариф`);
  }
  const row = await prisma.coach_offers.create({ data: { ...data, coach_id: toId(actor.id), sort_order: activeCount } });
  return mapOffer(row);
}

async function loadOwnOffer(actor, offerId) {
  const row = await prisma.coach_offers.findUnique({ where: { id: toId(offerId) } });
  if (!row || String(row.coach_id) !== String(actor.id)) throw httpError(404, "Тариф не найден");
  return row;
}

async function updateOffer(actor, offerId, body) {
  await loadOwnOffer(actor, offerId);
  const data = parseOffer(body);
  await assertOfferText(data);
  const row = await prisma.coach_offers.update({
    where: { id: toId(offerId) },
    data: { ...data, updated_at: new Date() },
  });
  return mapOffer(row);
}

/** Тариф не удаляется, а скрывается: на него ссылаются начатые сотрудничества и платежи. */
async function setOfferActive(actor, offerId, isActive) {
  const offer = await loadOwnOffer(actor, offerId);
  if (isActive && !offer.is_active) {
    const activeCount = await prisma.coach_offers.count({ where: { coach_id: toId(actor.id), is_active: true } });
    if (activeCount >= LIMITS.maxActive) {
      throw httpError(409, `Можно держать не больше ${LIMITS.maxActive} активных тарифов`);
    }
  }
  const row = await prisma.coach_offers.update({
    where: { id: toId(offerId) },
    data: { is_active: Boolean(isActive), updated_at: new Date() },
  });
  return mapOffer(row);
}

module.exports = { mapOffer, listMyOffers, createOffer, updateOffer, setOfferActive, LIMITS };
