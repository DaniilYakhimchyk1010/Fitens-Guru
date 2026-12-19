const pool = require("../db/pool");

/**
 * Каталог тренеров для клиента: только одобренные карточки с оплаченным размещением
 * и активным аккаунтом. Фильтры собираются в параметризованный WHERE.
 *
 * Каждый фильтр — отдельный фрагмент, чтобы при пустой выдаче можно было посчитать,
 * сколько тренеров найдётся без одного из них (подсказка «Уберите фильтр „Офлайн“»).
 */
const BASE_CTE = `
  WITH listed AS (
    SELECT
      u.id AS user_id,
      u.first_name,
      u.last_name,
      cp.photo_url,
      cp.headline,
      cp.bio,
      cp.city,
      cp.work_format::text AS work_format,
      cp.experience_years,
      cp.rating_avg,
      cp.reviews_count,
      cp.client_limit,
      COALESCE(cc.active_clients, 0) AS active_clients,
      (COALESCE(cc.active_clients, 0) >= cp.client_limit) AS is_busy,
      COALESCE(pp.has_badge, FALSE) AS is_promoted,
      COALESCE(pp.catalog_priority, 0) AS catalog_priority,
      offers.min_price_cents,
      offers.min_price_period,
      COALESCE(offers.offers_count, 0) AS offers_count,
      COALESCE(offers.has_nutrition, FALSE) AS has_nutrition,
      COALESCE(offers.has_chat, FALSE) AS has_chat,
      COALESCE(certs.verified_count, 0) AS verified_certificates,
      COALESCE(specs.codes, ARRAY[]::text[]) AS spec_codes,
      COALESCE(specs.names, ARRAY[]::text[]) AS spec_names,
      COALESCE(done.completed_count, 0) AS completed_engagements
    FROM coach_profiles cp
    JOIN users u ON u.id = cp.user_id AND u.is_active = TRUE
      AND EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = u.id AND r.code = 'COACH'
      )
    JOIN coach_platform_subscriptions sub
      ON sub.coach_id = cp.user_id AND sub.status = 'active' AND sub.current_period_end > NOW()
    JOIN platform_plans pp ON pp.id = sub.plan_id
    LEFT JOIN (
      SELECT coach_id, COUNT(*)::int AS active_clients FROM coach_clients GROUP BY coach_id
    ) cc ON cc.coach_id = cp.user_id
    LEFT JOIN LATERAL (
      SELECT
        MIN(o.price_cents) AS min_price_cents,
        (ARRAY_AGG(o.billing_period::text ORDER BY o.price_cents ASC))[1] AS min_price_period,
        COUNT(*)::int AS offers_count,
        BOOL_OR(o.includes_nutrition) AS has_nutrition,
        BOOL_OR(o.includes_chat) AS has_chat
      FROM coach_offers o
      WHERE o.coach_id = cp.user_id AND o.is_active = TRUE
    ) offers ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS verified_count
      FROM coach_certificates c WHERE c.coach_id = cp.user_id AND c.is_verified = TRUE
    ) certs ON TRUE
    LEFT JOIN LATERAL (
      SELECT ARRAY_AGG(s.code::text ORDER BY s.sort_order) AS codes, ARRAY_AGG(s.name::text ORDER BY s.sort_order) AS names
      FROM coach_specializations cs JOIN specializations s ON s.id = cs.specialization_id
      WHERE cs.coach_id = cp.user_id
    ) specs ON TRUE
    LEFT JOIN LATERAL (
      SELECT COUNT(*)::int AS completed_count
      FROM coach_engagements e
      WHERE e.coach_id = cp.user_id AND e.status IN ('active', 'paused', 'completed')
    ) done ON TRUE
    WHERE cp.moderation_status = 'approved'
  )
`;

/**
 * Собирает фрагменты WHERE по фильтрам. Возвращает { clauses: {key: sql}, params }.
 * Плейсхолдеры нумеруются по общему массиву params.
 */
function buildFilterClauses(filters) {
  const params = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  const clauses = {};

  if (filters.q) {
    const p = add(`%${filters.q}%`);
    clauses.q = `(first_name ILIKE ${p} OR last_name ILIKE ${p} OR (first_name || ' ' || last_name) ILIKE ${p} OR headline ILIKE ${p} OR city ILIKE ${p})`;
  }
  if (filters.specs?.length) {
    clauses.specs = `spec_codes && ${add(filters.specs)}::text[]`;
  }
  if (filters.format === "online") clauses.format = `work_format IN ('online', 'hybrid')`;
  if (filters.format === "offline") clauses.format = `work_format IN ('offline', 'hybrid')`;
  if (filters.city) {
    clauses.city = `LOWER(city) = LOWER(${add(filters.city)})`;
  }
  if (filters.priceMaxCents != null) {
    clauses.price = `min_price_cents IS NOT NULL AND min_price_cents <= ${add(filters.priceMaxCents)}`;
  }
  if (filters.ratingMin != null) {
    clauses.rating = `rating_avg IS NOT NULL AND rating_avg >= ${add(filters.ratingMin)}`;
  }
  if (filters.experienceMin != null) {
    clauses.experience = `COALESCE(experience_years, 0) >= ${add(filters.experienceMin)}`;
  }
  if (filters.available) clauses.available = `is_busy = FALSE`;
  if (filters.nutrition) clauses.nutrition = `has_nutrition = TRUE`;
  if (filters.verified) clauses.verified = `verified_certificates > 0`;
  if (filters.withReviews) clauses.withReviews = `reviews_count > 0`;
  return { clauses, params };
}

const ORDER_BY = {
  // Рекомендуемые: свободные выше занятых, продвижение, затем «байесовский» рейтинг
  // (тренер с одной пятёркой не обгоняет тренера с сорока отзывами 4.8).
  recommended: `is_busy ASC, catalog_priority DESC,
    ((COALESCE(rating_avg, 0) * reviews_count + 4.0 * 5) / (reviews_count + 5)) DESC,
    reviews_count DESC, user_id ASC`,
  rating: `rating_avg DESC NULLS LAST, reviews_count DESC, user_id ASC`,
  reviews: `reviews_count DESC, rating_avg DESC NULLS LAST, user_id ASC`,
  price_asc: `min_price_cents ASC NULLS LAST, user_id ASC`,
  price_desc: `min_price_cents DESC NULLS LAST, user_id ASC`,
  experience: `experience_years DESC NULLS LAST, user_id ASC`,
};

function whereSql(clauses) {
  const parts = Object.values(clauses);
  return parts.length ? `WHERE ${parts.join(" AND ")}` : "";
}

/** Фильтры без одного ключа (для подсказки, какой фильтр сильнее всего сужает выдачу). */
const FILTER_KEYS_BY_CLAUSE = {
  q: ["q"],
  specs: ["specs"],
  format: ["format"],
  city: ["city"],
  price: ["priceMaxCents"],
  rating: ["ratingMin"],
  experience: ["experienceMin"],
  available: ["available"],
  nutrition: ["nutrition"],
  verified: ["verified"],
  withReviews: ["withReviews"],
};
function withoutFilter(filters, clauseKey) {
  const copy = { ...filters };
  for (const key of FILTER_KEYS_BY_CLAUSE[clauseKey] || []) {
    copy[key] = Array.isArray(copy[key]) ? [] : null;
  }
  return copy;
}

async function searchCoaches(filters, { sort = "recommended", limit = 30, offset = 0 } = {}) {
  const { clauses, params } = buildFilterClauses(filters);
  const order = ORDER_BY[sort] || ORDER_BY.recommended;
  const listSql = `${BASE_CTE}
    SELECT *, COUNT(*) OVER()::int AS total_count FROM listed
    ${whereSql(clauses)}
    ORDER BY ${order}
    LIMIT ${Number(limit)} OFFSET ${Number(offset)}`;
  const { rows } = await pool.query(listSql, params);
  const total = rows[0]?.total_count ?? (offset > 0 ? null : 0);

  // Ничего не нашлось — сколько тренеров даст снятие каждого фильтра.
  let relaxHints = [];
  if (total === 0 && Object.keys(clauses).length > 0) {
    relaxHints = await Promise.all(
      Object.keys(clauses).map(async (key) => {
        const relaxed = buildFilterClauses(withoutFilter(filters, key));
        const { rows: countRows } = await pool.query(
          `${BASE_CTE} SELECT COUNT(*)::int AS n FROM listed ${whereSql(relaxed.clauses)}`,
          relaxed.params
        );
        return { filter: key, count: countRows[0].n };
      })
    );
    relaxHints = relaxHints.filter((h) => h.count > 0).sort((a, b) => b.count - a.count);
  }
  return { rows, total: total ?? 0, relaxHints };
}

async function getListedCoach(coachId) {
  const { rows } = await pool.query(`${BASE_CTE} SELECT * FROM listed WHERE user_id = $1`, [coachId]);
  return rows[0] || null;
}

/** Значения для панели фильтров: города и диапазон цен среди тренеров в каталоге. */
async function getFacets() {
  const { rows } = await pool.query(`${BASE_CTE}
    SELECT
      COUNT(*)::int AS total,
      ARRAY(SELECT DISTINCT city FROM listed WHERE city IS NOT NULL AND city <> '' ORDER BY city) AS cities,
      MIN(min_price_cents) AS price_min_cents,
      MAX(min_price_cents) AS price_max_cents
    FROM listed`);
  return rows[0];
}

module.exports = { searchCoaches, getListedCoach, getFacets };
