const coachCardRepository = require("../repositories/coachCardRepository");
const notificationsService = require("./notificationsService");
const moderationService = require("./moderationService");
const { normalizeMediaUrl } = require("../utils/mediaUrl");

/**
 * Жизненный цикл карточки тренера (moderation_status):
 *
 *   draft ──submit──▶ pending ──approve──▶ approved
 *     ▲                 │
 *     └─(правки)── rejected ◀──reject──┘
 *
 *   любой статус ──block──▶ blocked ──unblock──▶ pending (повторная проверка)
 *
 * Первое решение принимает автоматическая проверка (moderationService): чистая карточка
 * одобряется сразу, запрещённые слова не сохраняются, сомнительные тексты и контакты идут
 * администратору. Карточку, которую вернул администратор, повторно проверяет тоже он.
 *
 * Тренер правит карточку в статусах draft / rejected / approved.
 * В pending (на проверке) и blocked правка закрыта.
 */
const COACH_EDITABLE = ["draft", "rejected", "approved"];
const SUBMITTABLE = ["draft", "rejected"];

const WORK_FORMATS = ["online", "offline", "hybrid"];
const LIMITS = {
  name: 100,
  headline: 160,
  bio: 4000,
  city: 100,
  certificateTitle: 200,
  certificateIssuer: 200,
  maxCertificates: 20,
  maxSpecializations: 6,
};

/** Минимум для отправки на модерацию: то, без чего карточка в каталоге бесполезна. */
const SUBMIT_REQUIREMENTS = {
  headlineMin: 10,
  bioMin: 50,
};

function httpError(statusCode, message, extra = {}) {
  const error = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
}

// ---------------------------------------------------------------------------
// Валидация входных данных (всё, что пришло от клиента, — строки или undefined)
// ---------------------------------------------------------------------------

function optionalText(value, field, maxLength) {
  if (value === undefined) return undefined;
  const text = String(value ?? "").trim();
  if (text.length > maxLength) {
    throw httpError(400, `Поле «${field}»: не длиннее ${maxLength} символов`);
  }
  return text === "" ? null : text;
}

function requiredText(value, field, maxLength) {
  const text = optionalText(value, field, maxLength);
  if (text === null) throw httpError(400, `Поле «${field}» не может быть пустым`);
  return text;
}

function optionalInt(value, field, min, max) {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw httpError(400, `Поле «${field}»: целое число от ${min} до ${max}`);
  }
  return n;
}

// ---------------------------------------------------------------------------
// Представление карточки
// ---------------------------------------------------------------------------

function displayName(user) {
  if (!user) return null;
  return `${user.first_name || ""} ${user.last_name || ""}`.trim() || user.email || null;
}

function mapCertificate(c) {
  return {
    id: Number(c.id),
    title: c.title,
    issuer: c.issuer,
    issuedYear: c.issued_year,
    fileUrl: normalizeMediaUrl(c.file_url),
    isVerified: c.is_verified,
    verifiedAt: c.verified_at,
    createdAt: c.created_at,
  };
}

/** Чего не хватает для отправки на модерацию (человекочитаемые пункты). */
function missingForSubmit(card) {
  const missing = [];
  if (!card.photo_url) missing.push("фото");
  if (!card.headline || card.headline.length < SUBMIT_REQUIREMENTS.headlineMin) {
    missing.push(`короткое описание (от ${SUBMIT_REQUIREMENTS.headlineMin} символов)`);
  }
  if (!card.bio || card.bio.length < SUBMIT_REQUIREMENTS.bioMin) {
    missing.push(`рассказ о себе (от ${SUBMIT_REQUIREMENTS.bioMin} символов)`);
  }
  if (card.experience_years == null) missing.push("опыт работы");
  if (!card.specializations?.length) missing.push("хотя бы одна специализация");
  if (card.work_format !== "online" && !card.city) missing.push("город (для офлайн-занятий)");
  return missing;
}

function mapCard(card) {
  const missing = missingForSubmit(card);
  const status = card.moderation_status;
  return {
    coachId: Number(card.user_id),
    email: card.user?.email || null,
    firstName: card.user?.first_name || "",
    lastName: card.user?.last_name || "",
    isActive: card.user?.is_active ?? true,
    photoUrl: normalizeMediaUrl(card.photo_url),
    ageYears: card.age_years,
    achievements: card.achievements || "",
    headline: card.headline || "",
    bio: card.bio || "",
    experienceYears: card.experience_years,
    city: card.city || "",
    workFormat: card.work_format,
    specializations: (card.specializations || [])
      .map((s) => s.specialization)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((s) => ({ code: s.code, name: s.name })),
    certificates: (card.certificates || []).map(mapCertificate),
    moderation: {
      status,
      comment: card.moderation_comment,
      submittedAt: card.submitted_at,
      moderatedAt: card.moderated_at,
      moderatedBy: card.moderator
        ? { id: Number(card.moderator.id), name: displayName(card.moderator) }
        : null,
    },
    rating: {
      average: card.rating_avg != null ? Number(card.rating_avg) : null,
      count: card.reviews_count,
    },
    completeness: { ready: missing.length === 0, missing },
    canEdit: COACH_EDITABLE.includes(status),
    canSubmit: SUBMITTABLE.includes(status) && missing.length === 0,
    updatedAt: card.updated_at,
  };
}

async function loadCardOr404(coachId) {
  const card = await coachCardRepository.getCard(coachId);
  if (!card) throw httpError(404, "Карточка тренера не найдена");
  return card;
}

function editLockedError(status) {
  if (status === "pending") {
    return httpError(409, "Карточка на проверке у модератора — изменения станут доступны после решения");
  }
  if (status === "blocked") {
    return httpError(403, "Карточка заблокирована администратором");
  }
  return httpError(409, "Карточку сейчас нельзя изменить");
}

// ---------------------------------------------------------------------------
// Справочники
// ---------------------------------------------------------------------------

async function getDictionaries() {
  const specializations = await coachCardRepository.listSpecializations();
  return {
    specializations: specializations.map((s) => ({ code: s.code, name: s.name })),
    workFormats: [
      { code: "online", name: "Онлайн" },
      { code: "offline", name: "Офлайн (в зале)" },
      { code: "hybrid", name: "Онлайн и офлайн" },
    ],
    limits: { ...LIMITS, ...SUBMIT_REQUIREMENTS },
  };
}

// ---------------------------------------------------------------------------
// Действия тренера со своей карточкой
// ---------------------------------------------------------------------------

async function getMyCard(actor) {
  return mapCard(await loadCardOr404(actor.id));
}

/** Тексты карточки, которые видят клиенты: подпись поля → текст. */
function cardTexts(card) {
  return {
    "Имя": [card.user?.first_name, card.user?.last_name].filter(Boolean).join(" "),
    "Короткое описание": card.headline,
    "О себе": card.bio,
    "Город": card.city,
    "Достижения": card.achievements,
    "Сертификаты": (card.certificates || []).map((c) => [c.title, c.issuer].filter(Boolean).join(", ")).join("; "),
  };
}

/**
 * Одобренную карточку видно в каталоге: если правка сомнительная, карточка уходит на проверку.
 * Проверяются только изменённые поля, иначе уже одобренный текст каждый раз возвращался бы в очередь.
 */
async function recheckApproved(card, result) {
  if (card.moderation_status !== "approved" || result.verdict === "ok") return;
  const moved = await coachCardRepository.transitionStatus(card.user_id, ["approved"], {
    moderation_status: "pending",
    submitted_at: new Date(),
    moderation_comment: null,
  });
  if (!moved) return;
  await moderationService.logEvent({
    entity: "coach_card",
    entityId: card.user_id,
    userId: card.user_id,
    title: "Правка карточки тренера",
    decision: "review",
    reason: result.reason,
  });
  await notificationsService.notifyAdminsCoachSubmitted(card.user_id);
}

async function updateMyCard(actor, body, photoUrl) {
  const profile = {};
  const user = {};

  const firstName = body.firstName !== undefined ? requiredText(body.firstName, "Имя", LIMITS.name) : undefined;
  const lastName = body.lastName !== undefined ? requiredText(body.lastName, "Фамилия", LIMITS.name) : undefined;
  if (firstName !== undefined) user.first_name = firstName;
  if (lastName !== undefined) user.last_name = lastName;

  const headline = optionalText(body.headline, "Короткое описание", LIMITS.headline);
  const bio = optionalText(body.bio, "О себе", LIMITS.bio);
  const city = optionalText(body.city, "Город", LIMITS.city);
  const experienceYears = optionalInt(body.experienceYears, "Опыт, лет", 0, 70);

  if (headline !== undefined) profile.headline = headline;
  if (bio !== undefined) profile.bio = bio;
  if (city !== undefined) profile.city = city;
  if (experienceYears !== undefined) profile.experience_years = experienceYears;
  if (body.workFormat !== undefined) {
    const format = String(body.workFormat).trim();
    if (!WORK_FORMATS.includes(format)) throw httpError(400, "Формат работы: online, offline или hybrid");
    profile.work_format = format;
  }
  if (photoUrl) profile.photo_url = photoUrl;

  const before = await loadCardOr404(actor.id);
  const was = cardTexts(before);
  const now = cardTexts({ ...before, ...profile, user: { ...before.user, ...user } });
  const changed = Object.fromEntries(Object.entries(now).filter(([field, text]) => (text || "") !== (was[field] || "")));
  const check = await moderationService.assertClean(changed);

  const updated = await coachCardRepository.updateCardIfStatus(actor.id, COACH_EDITABLE, { profile, user });
  if (!updated) {
    const card = await loadCardOr404(actor.id);
    throw editLockedError(card.moderation_status);
  }
  await recheckApproved(before, check);
  return getMyCard(actor);
}

async function setMySpecializations(actor, body) {
  const raw = Array.isArray(body?.codes) ? body.codes : null;
  if (!raw) throw httpError(400, "Ожидается { codes: [...] }");
  const codes = [...new Set(raw.map((c) => String(c).trim()).filter(Boolean))];
  if (codes.length > LIMITS.maxSpecializations) {
    throw httpError(400, `Не больше ${LIMITS.maxSpecializations} специализаций`);
  }
  const found = await coachCardRepository.findSpecializationsByCodes(codes);
  if (found.length !== codes.length) {
    const known = new Set(found.map((s) => s.code));
    throw httpError(400, `Неизвестные специализации: ${codes.filter((c) => !known.has(c)).join(", ")}`);
  }

  const updated = await coachCardRepository.replaceSpecializationsIfStatus(
    actor.id,
    COACH_EDITABLE,
    found.map((s) => s.id)
  );
  if (!updated) {
    const card = await loadCardOr404(actor.id);
    throw editLockedError(card.moderation_status);
  }
  return getMyCard(actor);
}

async function addMyCertificate(actor, body, fileUrl) {
  const card = await loadCardOr404(actor.id);
  if (!COACH_EDITABLE.includes(card.moderation_status)) throw editLockedError(card.moderation_status);
  if ((await coachCardRepository.countCertificates(actor.id)) >= LIMITS.maxCertificates) {
    throw httpError(400, `Не больше ${LIMITS.maxCertificates} сертификатов`);
  }
  const title = requiredText(body.title, "Название сертификата", LIMITS.certificateTitle);
  const issuer = optionalText(body.issuer, "Кем выдан", LIMITS.certificateIssuer) ?? null;
  const check = await moderationService.assertClean({ "Сертификат": [title, issuer].filter(Boolean).join(", ") });
  await coachCardRepository.addCertificate(actor.id, {
    title,
    issuer,
    issuedYear: optionalInt(body.issuedYear, "Год выдачи", 1950, new Date().getFullYear()) ?? null,
    fileUrl: fileUrl || null,
  });
  await recheckApproved(card, check);
  return getMyCard(actor);
}

async function deleteMyCertificate(actor, certificateId) {
  const card = await loadCardOr404(actor.id);
  if (!COACH_EDITABLE.includes(card.moderation_status)) throw editLockedError(card.moderation_status);
  const deleted = await coachCardRepository.deleteCertificate(actor.id, certificateId);
  if (!deleted) throw httpError(404, "Сертификат не найден");
  return getMyCard(actor);
}

async function submitMyCard(actor) {
  const card = await loadCardOr404(actor.id);
  if (!SUBMITTABLE.includes(card.moderation_status)) {
    if (card.moderation_status === "pending") throw httpError(409, "Карточка уже на проверке");
    if (card.moderation_status === "approved") throw httpError(409, "Карточка уже одобрена");
    throw editLockedError(card.moderation_status);
  }
  const missing = missingForSubmit(card);
  if (missing.length) {
    throw httpError(400, `Заполните перед отправкой: ${missing.join(", ")}`, { missing });
  }

  const check = await moderationService.checkTexts(cardTexts(card));
  // Если карточку вернул администратор, повторную проверку проводит тоже он.
  const returnedByAdmin = card.moderation_status === "rejected" && card.moderated_by != null;
  const decision =
    check.verdict === "block"
      ? "reject"
      : check.verdict === "ok" && check.settings.autoApprove && !returnedByAdmin
        ? "approve"
        : "review";

  const now = new Date();
  const comment = decision === "reject" ? `Автоматическая проверка. Уберите: ${check.reason}` : null;
  const moved = await coachCardRepository.transitionStatus(actor.id, SUBMITTABLE, {
    moderation_status: { approve: "approved", review: "pending", reject: "rejected" }[decision],
    submitted_at: now,
    moderation_comment: comment,
    // Решение принял не человек. Отклонённую администратором карточку оставляем за ним.
    ...(decision === "review" ? {} : { moderated_at: now }),
    ...(decision === "review" || returnedByAdmin ? {} : { moderated_by: null }),
  });
  if (!moved) throw httpError(409, "Статус карточки изменился, обновите страницу");

  await moderationService.logEvent({
    entity: "coach_card",
    entityId: actor.id,
    userId: actor.id,
    title: "Карточка тренера",
    decision,
    reason: check.reason || (returnedByAdmin ? "Карточку ранее вернул администратор" : null),
  });
  if (decision === "review") await notificationsService.notifyAdminsCoachSubmitted(actor.id);
  else await notificationsService.notifyCoachModerationResult(actor.id, decision, comment);
  return getMyCard(actor);
}

// ---------------------------------------------------------------------------
// Модерация (администратор)
// ---------------------------------------------------------------------------

const MODERATION_ACTIONS = {
  approve: { from: ["pending"], to: "approved", commentRequired: false },
  reject: { from: ["pending"], to: "rejected", commentRequired: true },
  block: { from: ["draft", "pending", "approved", "rejected"], to: "blocked", commentRequired: true },
  unblock: { from: ["blocked"], to: "pending", commentRequired: false },
};

const STATUS_LABELS = {
  draft: "черновик",
  pending: "на проверке",
  approved: "одобрена",
  rejected: "отклонена",
  blocked: "заблокирована",
};

async function listModerationQueue(statusRaw) {
  const status = statusRaw ? String(statusRaw).trim() : "pending";
  if (status !== "all" && !STATUS_LABELS[status]) {
    throw httpError(400, "Статус: draft, pending, approved, rejected, blocked или all");
  }
  const [rows, counts] = await Promise.all([
    coachCardRepository.listForModeration({ status: status === "all" ? null : status }),
    coachCardRepository.countByStatus(),
  ]);
  return {
    status,
    counts: Object.fromEntries(Object.keys(STATUS_LABELS).map((s) => [s, counts[s] || 0])),
    items: rows.map((row) => ({
      coachId: Number(row.user_id),
      name: displayName(row.user),
      email: row.user?.email || null,
      photoUrl: normalizeMediaUrl(row.photo_url),
      headline: row.headline || "",
      status: row.moderation_status,
      submittedAt: row.submitted_at,
      moderatedAt: row.moderated_at,
      specializations: row.specializations.map((s) => s.specialization.name),
      certificatesCount: row._count.certificates,
    })),
  };
}

async function getCardForModeration(coachId) {
  const card = await loadCardOr404(coachId);
  const { hits } = await moderationService.checkTexts(cardTexts(card));
  return { ...mapCard(card), autoCheck: { hits } };
}

async function moderate(actor, coachId, action, body) {
  const rule = MODERATION_ACTIONS[action];
  if (!rule) throw httpError(400, "Действие: approve, reject, block или unblock");
  if (Number(coachId) === Number(actor.id)) {
    throw httpError(403, "Нельзя модерировать собственную карточку");
  }

  const comment = optionalText(body?.comment, "Комментарий", 2000) ?? null;
  if (rule.commentRequired && (!comment || comment.length < 5)) {
    throw httpError(400, "Укажите причину (от 5 символов) — её увидит тренер");
  }

  const card = await loadCardOr404(coachId);
  if (!rule.from.includes(card.moderation_status)) {
    throw httpError(
      409,
      `Нельзя выполнить «${action}» для карточки в статусе «${STATUS_LABELS[card.moderation_status]}»`
    );
  }

  const moved = await coachCardRepository.transitionStatus(coachId, rule.from, {
    moderation_status: rule.to,
    moderation_comment: comment,
    moderated_at: new Date(),
    moderated_by: BigInt(actor.id),
    ...(rule.to === "pending" ? { submitted_at: new Date() } : {}),
  });
  if (!moved) throw httpError(409, "Статус карточки изменился, обновите страницу");

  await notificationsService.notifyCoachModerationResult(coachId, action, comment);
  return getCardForModeration(coachId);
}

async function setCertificateVerified(certificateId, verifiedRaw) {
  if (typeof verifiedRaw !== "boolean") throw httpError(400, "Ожидается { verified: true | false }");
  const cert = await coachCardRepository.setCertificateVerified(certificateId, verifiedRaw);
  if (!cert) throw httpError(404, "Сертификат не найден");
  return mapCertificate(cert);
}

module.exports = {
  getDictionaries,
  getMyCard,
  updateMyCard,
  setMySpecializations,
  addMyCertificate,
  deleteMyCertificate,
  submitMyCard,
  listModerationQueue,
  getCardForModeration,
  moderate,
  setCertificateVerified,
  // для тестов
  missingForSubmit,
  MODERATION_ACTIONS,
};
