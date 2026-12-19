const coachProfilesRepository = require("../repositories/coachProfilesRepository");
const moderationService = require("./moderationService");
const { normalizeMediaUrl } = require("../utils/mediaUrl");
const { mapCapacity } = require("./coachCapacityService");
const httpError = require("../utils/httpError");

function mapCoachProfile(row) {
  if (!row) return null;
  return {
    id: Number(row.user_id),
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    photoUrl: normalizeMediaUrl(row.photo_url),
    achievements: row.achievements != null ? String(row.achievements) : "",
    ageYears: row.age_years != null ? Number(row.age_years) : null,
    updatedAt: row.updated_at || null,
    moderationStatus: row.moderation_status || null,
    // Есть ли тренер в каталоге (одобрен + оплачено размещение) и отмечен ли значком продвижения.
    isListed: Boolean(row.is_listed),
    isPromoted: Boolean(row.is_listed && row.has_badge),
    // Набор клиентов: { limit, activeClients, slotsLeft, isBusy } — «Пока занят», если мест нет.
    capacity:
      row.client_limit != null
        ? mapCapacity({ limit: Number(row.client_limit), activeClients: Number(row.active_clients) })
        : null,
  };
}

async function listPublicCoachProfiles(viewer = {}) {
  const roles = viewer.roles || [];
  const rows = await coachProfilesRepository.listCoachProfiles({
    includeUnapproved: roles.includes("ADMIN"),
    includeUserId: roles.includes("COACH") && viewer.userId ? Number(viewer.userId) : null,
  });
  return rows.map(mapCoachProfile);
}

async function getCoachProfile(userId) {
  const row = await coachProfilesRepository.getCoachProfile(userId);
  if (!row) {
    throw httpError(404, "Тренер не найден");
  }
  return mapCoachProfile(row);
}

async function updateCoachProfile(actor, coachUserId, data) {
  const targetId = Number(coachUserId);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    throw httpError(400, "Некорректный id тренера");
  }

  const isAdmin = (actor.roles || []).includes("ADMIN");
  const isSelfCoach =
    (actor.roles || []).includes("COACH") && Number(actor.id) === targetId;
  if (!isAdmin && !isSelfCoach) {
    throw httpError(403, "Forbidden");
  }

  const isCoach = await coachProfilesRepository.userHasRole(targetId, "COACH");
  if (!isCoach) {
    throw httpError(400, "Пользователь не является тренером");
  }

  // Пока карточка на проверке или заблокирована, тренер не может менять её содержимое
  // (фото и имя — часть карточки). Администратор может.
  if (!isAdmin) {
    const current = await coachProfilesRepository.getCoachProfile(targetId);
    if (current?.moderation_status === "pending") {
      throw httpError(409, "Карточка на проверке у модератора — изменения станут доступны после решения");
    }
    if (current?.moderation_status === "blocked") {
      throw httpError(403, "Карточка заблокирована администратором");
    }
  }

  const firstName = String(data.firstName || "").trim();
  const lastName = String(data.lastName || "").trim();
  if (!firstName || !lastName) {
    throw httpError(400, "Укажите имя и фамилию");
  }

  let ageYears = null;
  if (data.ageYears !== undefined && data.ageYears !== null && String(data.ageYears).trim() !== "") {
    ageYears = Number(data.ageYears);
    if (!Number.isFinite(ageYears) || ageYears < 16 || ageYears > 100) {
      throw httpError(400, "Возраст: от 16 до 100");
    }
    ageYears = Math.round(ageYears);
  }

  const achievements = String(data.achievements ?? "").trim();

  if (!isAdmin) {
    // Эти поля видны в каталоге, а очереди на проверку у этой формы нет.
    await moderationService.assertClean({ "Имя": `${firstName} ${lastName}`, "Достижения": achievements }, { strict: true });
  }

  await coachProfilesRepository.updateCoachName(targetId, firstName, lastName);
  await coachProfilesRepository.upsertCoachProfile(targetId, {
    photoUrl: data.photoUrl,
    achievements,
    ageYears,
  });

  return getCoachProfile(targetId);
}

module.exports = {
  listPublicCoachProfiles,
  getCoachProfile,
  updateCoachProfile,
};
