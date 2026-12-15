const { prisma, toId } = require("../db/prisma");
const catalogRepository = require("../repositories/catalogRepository");
const reviewsService = require("./reviewsService");
const engagementsService = require("./engagementsService");
const { mapOffer } = require("./coachOffersService");
const { mapCapacity } = require("./coachCapacityService");
const { normalizeMediaUrl } = require("../utils/mediaUrl");

/**
 * Каталог тренеров для клиента: поиск, фильтры, сортировка, страница тренера
 * с тарифами, проверенными сертификатами и отзывами проверенных клиентов.
 */
const SORTS = ["recommended", "rating", "reviews", "price_asc", "price_desc", "experience"];
const FORMATS = ["online", "offline"];
const FILTER_LABELS = {
  q: "Поиск",
  specs: "Цель",
  format: "Формат",
  city: "Город",
  price: "Цена",
  rating: "Рейтинг",
  experience: "Опыт",
  available: "Принимает клиентов",
  nutrition: "С питанием",
  verified: "Проверенные дипломы",
  withReviews: "С отзывами",
};

function list(value) {
  if (Array.isArray(value)) return value.flatMap((v) => String(v).split(",")).map((s) => s.trim()).filter(Boolean);
  if (value == null || value === "") return [];
  return String(value).split(",").map((s) => s.trim()).filter(Boolean);
}

function optionalNumber(value, min, max) {
  if (value == null || String(value).trim() === "") return null;
  const n = Number(String(value).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function flag(value) {
  return value === "1" || value === "true" || value === true;
}

function parseFilters(query = {}) {
  const priceMax = optionalNumber(query.priceMax, 0, 100000);
  return {
    q: String(query.q || "").trim().slice(0, 80) || null,
    specs: list(query.specs).filter((s) => /^[a-z_]{2,50}$/.test(s)).slice(0, 11),
    format: FORMATS.includes(query.format) ? query.format : null,
    city: String(query.city || "").trim().slice(0, 100) || null,
    priceMaxCents: priceMax != null ? Math.round(priceMax * 100) : null,
    ratingMin: optionalNumber(query.ratingMin, 1, 5),
    experienceMin: optionalNumber(query.experienceMin, 0, 70),
    available: flag(query.available),
    nutrition: flag(query.nutrition),
    verified: flag(query.verified),
    withReviews: flag(query.withReviews),
  };
}

function mapListItem(row) {
  const capacity = mapCapacity({ limit: Number(row.client_limit), activeClients: Number(row.active_clients) });
  return {
    id: Number(row.user_id),
    name: [row.first_name, row.last_name].filter(Boolean).join(" "),
    firstName: row.first_name || "",
    lastName: row.last_name || "",
    photoUrl: normalizeMediaUrl(row.photo_url),
    headline: row.headline || "",
    city: row.city || "",
    workFormat: row.work_format,
    experienceYears: row.experience_years,
    specializations: (row.spec_codes || []).map((code, i) => ({ code, name: row.spec_names[i] })),
    rating: {
      average: row.rating_avg != null ? Number(row.rating_avg) : null,
      count: Number(row.reviews_count || 0),
    },
    priceFromCents: row.min_price_cents != null ? Number(row.min_price_cents) : null,
    priceFromPeriod: row.min_price_period || null,
    offersCount: Number(row.offers_count || 0),
    hasNutrition: Boolean(row.has_nutrition),
    hasChat: Boolean(row.has_chat),
    verifiedCertificates: Number(row.verified_certificates || 0),
    clientsServed: Number(row.completed_engagements || 0),
    isPromoted: Boolean(row.is_promoted),
    capacity,
  };
}

async function search(query = {}) {
  const filters = parseFilters(query);
  const sort = SORTS.includes(query.sort) ? query.sort : "recommended";
  const limit = Math.min(60, Math.max(1, Number(query.limit) || 30));
  const offset = Math.max(0, Number(query.offset) || 0);
  const { rows, total, relaxHints } = await catalogRepository.searchCoaches(filters, { sort, limit, offset });
  return {
    items: rows.map(mapListItem),
    total,
    sort,
    relaxHints: relaxHints.map((h) => ({ ...h, label: FILTER_LABELS[h.filter] || h.filter })),
  };
}

async function getFilterOptions() {
  const [facets, specs] = await Promise.all([
    catalogRepository.getFacets(),
    prisma.specializations.findMany({ orderBy: [{ sort_order: "asc" }, { id: "asc" }] }),
  ]);
  return {
    total: facets?.total || 0,
    specializations: specs.map((s) => ({ code: s.code, name: s.name })),
    cities: facets?.cities || [],
    priceMinCents: facets?.price_min_cents != null ? Number(facets.price_min_cents) : null,
    priceMaxCents: facets?.price_max_cents != null ? Number(facets.price_max_cents) : null,
    formats: [
      { code: "online", name: "Онлайн" },
      { code: "offline", name: "Офлайн" },
    ],
    sorts: [
      { code: "recommended", name: "Рекомендуемые" },
      { code: "rating", name: "По рейтингу" },
      { code: "reviews", name: "По числу отзывов" },
      { code: "price_asc", name: "Сначала дешевле" },
      { code: "price_desc", name: "Сначала дороже" },
      { code: "experience", name: "По опыту" },
    ],
  };
}

/**
 * Страница тренера. Видна, пока тренер в каталоге; свой бывший или текущий тренер
 * виден клиенту всегда (чтобы оставить отзыв, даже если размещение закончилось).
 */
async function getCoach(coachIdRaw, viewer = {}) {
  const coachId = toId(coachIdRaw);
  let row = await catalogRepository.getListedCoach(coachId);
  const isClient = (viewer.roles || []).includes("CLIENT");
  let viewerState = null;
  if (isClient && viewer.id) {
    viewerState = await engagementsService.getViewerStateForCoach(viewer.id, coachId);
  }
  const isSelf = String(viewer.id) === String(coachId);
  const isAdmin = (viewer.roles || []).includes("ADMIN");
  if (!row && !(viewerState?.wasClient || viewerState?.openEngagement || isSelf || isAdmin)) {
    const error = new Error("Тренер не найден или сейчас не размещён в каталоге");
    error.statusCode = 404;
    throw error;
  }

  const [profile, offers, certificates, reviews] = await Promise.all([
    prisma.coach_profiles.findUnique({
      where: { user_id: coachId },
      include: {
        user: { select: { first_name: true, last_name: true } },
        specializations: { select: { specialization: { select: { code: true, name: true, sort_order: true } } } },
      },
    }),
    prisma.coach_offers.findMany({
      where: { coach_id: coachId, is_active: true },
      orderBy: [{ sort_order: "asc" }, { price_cents: "asc" }],
    }),
    prisma.coach_certificates.findMany({
      where: { coach_id: coachId },
      orderBy: [{ is_verified: "desc" }, { issued_year: "desc" }],
    }),
    reviewsService.listCoachReviews(coachId, { limit: 5 }),
  ]);
  if (!profile) {
    const error = new Error("Тренер не найден");
    error.statusCode = 404;
    throw error;
  }

  const base = row
    ? mapListItem(row)
    : {
        id: Number(coachId),
        name: [profile.user.first_name, profile.user.last_name].filter(Boolean).join(" "),
        photoUrl: normalizeMediaUrl(profile.photo_url),
        headline: profile.headline || "",
        city: profile.city || "",
        workFormat: profile.work_format,
        experienceYears: profile.experience_years,
        specializations: profile.specializations
          .map((s) => s.specialization)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((s) => ({ code: s.code, name: s.name })),
        rating: { average: profile.rating_avg != null ? Number(profile.rating_avg) : null, count: profile.reviews_count },
        capacity: null,
      };

  let canRequest = Boolean(row) && isClient;
  let requestBlockedReason = null;
  if (!row) requestBlockedReason = "Тренер сейчас не принимает заявки через каталог";
  else if (base.capacity?.isBusy) requestBlockedReason = "Тренер набрал максимум клиентов";
  else if (viewerState?.openEngagement) requestBlockedReason = "Заявка уже отправлена";
  else if (!offers.length) requestBlockedReason = "Тренер ещё не добавил тарифы";
  if (requestBlockedReason) canRequest = false;

  return {
    ...base,
    bio: profile.bio || "",
    achievements: profile.achievements || "",
    ageYears: profile.age_years,
    isListed: Boolean(row),
    offers: offers.map(mapOffer),
    certificates: certificates.map((c) => ({
      id: Number(c.id),
      title: c.title,
      issuer: c.issuer || "",
      issuedYear: c.issued_year,
      isVerified: c.is_verified,
    })),
    reviews,
    viewer: {
      isSelf,
      canRequest,
      requestBlockedReason,
      ...(viewerState || {}),
    },
  };
}

async function listReviews(coachId, query = {}) {
  const rating = Number(query.rating);
  return reviewsService.listCoachReviews(toId(coachId), {
    limit: query.limit,
    offset: query.offset,
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null,
  });
}

module.exports = { search, getFilterOptions, getCoach, listReviews, parseFilters };
