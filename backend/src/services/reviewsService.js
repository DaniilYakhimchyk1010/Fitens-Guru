const { prisma, toId } = require("../db/prisma");
const notificationsService = require("./notificationsService");
const moderationService = require("./moderationService");

/**
 * Отзывы о тренере. Правило доверия: отзыв пишет только клиент, у которого с этим
 * тренером было реальное сотрудничество (coach_engagements), и только одно на
 * сотрудничество (UNIQUE engagement_id). Поэтому каждый отзыв в каталоге помечен
 * «Проверенный клиент» и показывает, сколько длилось сотрудничество.
 *
 * Когда можно написать:
 *  - сотрудничество завершено, или
 *  - идёт не меньше REVIEW_MIN_DAYS дней (первое впечатление — не отзыв).
 * Заявка, отклонённая или неоплаченная, права на отзыв не даёт.
 */
const REVIEW_MIN_DAYS = 7;
const TEXT_MAX = 2000;
const REPLY_MAX = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Отзыв скрыла автоматическая проверка, администратор ещё не решил. */
const ON_REVIEW_REASON = "На проверке у модератора";

const REVIEWABLE_STATUSES = ["active", "paused", "completed", "disputed"];

function httpError(statusCode, message, extra = {}) {
  return Object.assign(new Error(message), { statusCode }, extra);
}

/** Почему по этому сотрудничеству нельзя оставить отзыв (null — можно). */
function reviewBlockReason(engagement, now = new Date()) {
  if (!engagement.started_at || !REVIEWABLE_STATUSES.includes(engagement.status)) {
    return "Отзыв можно оставить, когда сотрудничество начнётся";
  }
  if (engagement.status === "completed") return null;
  const days = Math.floor((now.getTime() - engagement.started_at.getTime()) / DAY_MS);
  if (days < REVIEW_MIN_DAYS) {
    const left = REVIEW_MIN_DAYS - days;
    return `Отзыв можно оставить через ${left} ${pluralDays(left)} сотрудничества`;
  }
  return null;
}

function pluralDays(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "день";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "дня";
  return "дней";
}

/** «Иван П.» — полное имя автора в публичном отзыве не показываем. */
function publicAuthorName(user) {
  const first = String(user?.first_name || "").trim();
  const lastInitial = String(user?.last_name || "").trim().charAt(0);
  if (!first) return "Клиент";
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

function durationDays(engagement) {
  if (!engagement?.started_at) return null;
  const end = engagement.ended_at || new Date();
  return Math.max(1, Math.round((end.getTime() - engagement.started_at.getTime()) / DAY_MS));
}

function mapPublicReview(r) {
  return {
    id: Number(r.id),
    rating: r.rating,
    text: r.text || "",
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    author: publicAuthorName(r.client),
    // Отзыв привязан к реальному сотрудничеству — это и есть «проверка».
    verified: true,
    offerTitle: r.engagement?.offer_title_snapshot || null,
    engagementDays: durationDays(r.engagement),
    engagementFinished: r.engagement?.status === "completed",
    coachReply: r.coach_reply || null,
    coachRepliedAt: r.coach_replied_at || null,
  };
}

const REVIEW_INCLUDE = {
  client: { select: { first_name: true, last_name: true } },
  engagement: { select: { offer_title_snapshot: true, started_at: true, ended_at: true, status: true } },
};

/** Пересчитывает денормализованный рейтинг тренера (скрытые отзывы не считаются). */
async function recomputeCoachRating(coachId, db = prisma) {
  const agg = await db.coach_reviews.aggregate({
    where: { coach_id: toId(coachId), is_hidden: false },
    _avg: { rating: true },
    _count: { _all: true },
  });
  const count = agg._count._all;
  const avg = count ? Math.round(agg._avg.rating * 100) / 100 : null;
  await db.coach_profiles.update({
    where: { user_id: toId(coachId) },
    data: { rating_avg: avg, reviews_count: count },
  });
  return { average: avg, count };
}

async function listCoachReviews(coachId, { limit = 10, offset = 0, rating = null } = {}) {
  const where = { coach_id: toId(coachId), is_hidden: false };
  if (rating) where.rating = rating;
  const [rows, total, distribution] = await Promise.all([
    prisma.coach_reviews.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: Math.min(50, Math.max(1, Number(limit) || 10)),
      skip: Math.max(0, Number(offset) || 0),
    }),
    prisma.coach_reviews.count({ where }),
    prisma.coach_reviews.groupBy({
      by: ["rating"],
      where: { coach_id: toId(coachId), is_hidden: false },
      _count: { _all: true },
    }),
  ]);
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const d of distribution) dist[d.rating] = d._count._all;
  return { items: rows.map(mapPublicReview), total, distribution: dist };
}

function parseRating(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 5) throw httpError(400, "Поставьте оценку от 1 до 5", { field: "rating" });
  return n;
}

function parseText(value) {
  const text = String(value ?? "").trim();
  if (text.length > TEXT_MAX) throw httpError(400, `Отзыв — до ${TEXT_MAX} символов`, { field: "text" });
  return text || null;
}

/**
 * Клиент оставляет или меняет отзыв по своему сотрудничеству.
 * Оценку ниже 4 без текста не принимаем: тренеру и другим клиентам нужна причина.
 */
async function upsertMyReview(actor, engagementId, body = {}) {
  const engagement = await prisma.coach_engagements.findUnique({
    where: { id: toId(engagementId) },
    include: { review: true },
  });
  // Чужое сотрудничество неотличимо от несуществующего.
  if (!engagement || String(engagement.client_id) !== String(actor.id)) {
    throw httpError(404, "Сотрудничество не найдено");
  }
  const blocked = reviewBlockReason(engagement);
  if (blocked && !engagement.review) throw httpError(409, blocked);

  const rating = parseRating(body.rating);
  const text = parseText(body.text);
  if (rating <= 3 && (!text || text.length < 20)) {
    throw httpError(400, "Расскажите, что не понравилось, — от 20 символов", { field: "text" });
  }

  const isNew = !engagement.review;
  const check = await moderationService.assertClean({ "Отзыв": text });
  const needsReview = check.verdict === "review";
  const wasOnReview = Boolean(engagement.review?.is_hidden) && engagement.review.hidden_reason === ON_REVIEW_REASON;
  const hiddenByAdmin = Boolean(engagement.review?.is_hidden) && !wasOnReview;
  // Отзыв, скрытый администратором, правкой не вернуть.
  let visibility = {};
  if (needsReview && !hiddenByAdmin) visibility = { is_hidden: true, hidden_reason: ON_REVIEW_REASON };
  else if (wasOnReview) visibility = { is_hidden: false, hidden_reason: null };
  const review = await prisma.$transaction(async (tx) => {
    const saved = isNew
      ? await tx.coach_reviews.create({
          data: {
            engagement_id: engagement.id,
            coach_id: engagement.coach_id,
            client_id: engagement.client_id,
            rating,
            text,
            ...visibility,
          },
          include: REVIEW_INCLUDE,
        })
      : await tx.coach_reviews.update({
          where: { id: engagement.review.id },
          data: { rating, text, ...visibility, updated_at: new Date() },
          include: REVIEW_INCLUDE,
        });
    await recomputeCoachRating(engagement.coach_id, tx);
    return saved;
  });

  if (review.is_hidden) {
    if (needsReview && !hiddenByAdmin) {
      await moderationService.logEvent({
        entity: "review",
        entityId: review.id,
        userId: actor.id,
        title: text,
        decision: "review",
        reason: check.reason,
      });
      await notificationsService.notifyAdmins("Отзыв о тренере ждёт проверки в разделе «Модерация».");
    }
    return { ...mapPublicReview(review), isHidden: true, hiddenReason: review.hidden_reason };
  }

  await notificationsService.notifyUserSafe(
    engagement.coach_id,
    isNew
      ? `Новый отзыв: ${rating} из 5. Ответьте клиенту в разделе «Карточка» → «Отзывы».`
      : `Клиент изменил отзыв: теперь ${rating} из 5.`
  );
  return mapPublicReview(review);
}

/** Отзывы о себе для тренера (включая скрытые модератором — с причиной). */
async function listMyReviewsAsCoach(actor) {
  const rows = await prisma.coach_reviews.findMany({
    where: { coach_id: toId(actor.id) },
    include: REVIEW_INCLUDE,
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    take: 100,
  });
  const profile = await prisma.coach_profiles.findUnique({
    where: { user_id: toId(actor.id) },
    select: { rating_avg: true, reviews_count: true },
  });
  return {
    rating: {
      average: profile?.rating_avg != null ? Number(profile.rating_avg) : null,
      count: profile?.reviews_count || 0,
    },
    items: rows.map((r) => ({
      ...mapPublicReview(r),
      isHidden: r.is_hidden,
      hiddenReason: r.hidden_reason || null,
    })),
  };
}

async function replyAsCoach(actor, reviewId, body = {}) {
  const review = await prisma.coach_reviews.findUnique({ where: { id: toId(reviewId) } });
  if (!review || String(review.coach_id) !== String(actor.id)) throw httpError(404, "Отзыв не найден");
  const text = String(body.text ?? "").trim();
  if (text.length > REPLY_MAX) throw httpError(400, `Ответ — до ${REPLY_MAX} символов`, { field: "text" });
  await moderationService.assertClean({ "Ответ": text }, { strict: true });
  const updated = await prisma.coach_reviews.update({
    where: { id: review.id },
    data: { coach_reply: text || null, coach_replied_at: text ? new Date() : null },
    include: REVIEW_INCLUDE,
  });
  if (text) {
    await notificationsService.notifyUserSafe(review.client_id, "Тренер ответил на ваш отзыв.");
  }
  return mapPublicReview(updated);
}

/** Администратор скрывает отзыв (оскорбления, реклама, персональные данные) или возвращает его. */
async function setHiddenByAdmin(actor, reviewId, body = {}) {
  const hidden = Boolean(body.hidden);
  const reason = String(body.reason ?? "").trim();
  if (hidden && reason.length < 5) throw httpError(400, "Укажите причину — её увидят клиент и тренер", { field: "reason" });
  const review = await prisma.coach_reviews.findUnique({ where: { id: toId(reviewId) } });
  if (!review) throw httpError(404, "Отзыв не найден");
  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.coach_reviews.update({
      where: { id: review.id },
      data: { is_hidden: hidden, hidden_reason: hidden ? reason : null, updated_at: new Date() },
      include: REVIEW_INCLUDE,
    });
    await recomputeCoachRating(review.coach_id, tx);
    return saved;
  });
  if (hidden) {
    await notificationsService.notifyUserSafe(review.client_id, `Ваш отзыв скрыт модератором: ${reason}`);
  }
  return { ...mapPublicReview(updated), isHidden: updated.is_hidden, hiddenReason: updated.hidden_reason };
}

async function listForAdmin({ hidden } = {}) {
  const where = {};
  if (hidden === "1") where.is_hidden = true;
  if (hidden === "0") where.is_hidden = false;
  const rows = await prisma.coach_reviews.findMany({
    where,
    include: { ...REVIEW_INCLUDE, coach: { select: { user: { select: { first_name: true, last_name: true } } } } },
    orderBy: [{ created_at: "desc" }],
    take: 200,
  });
  return rows.map((r) => ({
    ...mapPublicReview(r),
    coachId: Number(r.coach_id),
    coachName: [r.coach?.user?.first_name, r.coach?.user?.last_name].filter(Boolean).join(" "),
    isHidden: r.is_hidden,
    hiddenReason: r.hidden_reason || null,
  }));
}

module.exports = {
  REVIEW_MIN_DAYS,
  ON_REVIEW_REASON,
  reviewBlockReason,
  listCoachReviews,
  upsertMyReview,
  listMyReviewsAsCoach,
  replyAsCoach,
  setHiddenByAdmin,
  listForAdmin,
  recomputeCoachRating,
  mapPublicReview,
};
