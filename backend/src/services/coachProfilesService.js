const coachProfilesRepository = require("../repositories/coachProfilesRepository");
const moderationService = require("./moderationService");
const { normalizeMediaUrl } = require("../utils/mediaUrl");
const { mapCapacity } = require("./coachCapacityService");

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
    const error = new Error("Тренер не найден");
    error.statusCode = 404;
    throw error;
  }
  return mapCoachProfile(row);
}

async function updateCoachProfile(actor, coachUserId, data) {
  const targetId = Number(coachUserId);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    const error = new Error("Некорректный id тренера");
    error.statusCode = 400;
    throw error;
  }

  const isAdmin = (actor.roles || []).includes("ADMIN");
  const isSelfCoach =
    (actor.roles || []).includes("COACH") && Number(actor.id) === targetId;
  if (!isAdmin && !isSelfCoach) {
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }

  const isCoach = await coachProfilesRepository.userHasRole(targetId, "COACH");
  if (!isCoach) {
    const error = new Error("Пользователь не является тренером");
    error.statusCode = 400;
    throw error;
  }

  // Пока карточка на проверке или заблокирована, тренер не может менять её содержимое
  // (фото и имя — часть карточки). Администратор может.
  if (!isAdmin) {
    const current = await coachProfilesRepository.getCoachProfile(targetId);
    if (current?.moderation_status === "pending") {
      const error = new Error("Карточка на проверке у модератора — изменения станут доступны после решения");
      error.statusCode = 409;
      throw error;
    }
    if (current?.moderation_status === "blocked") {
      const error = new Error("Карточка заблокирована администратором");
      error.statusCode = 403;
      throw error;
    }
  }

  const firstName = String(data.firstName || "").trim();
  const lastName = String(data.lastName || "").trim();
  if (!firstName || !lastName) {
    const error = new Error("Укажите имя и фамилию");
    error.statusCode = 400;
    throw error;
  }

  let ageYears = null;
  if (data.ageYears !== undefined && data.ageYears !== null && String(data.ageYears).trim() !== "") {
    ageYears = Number(data.ageYears);
    if (!Number.isFinite(ageYears) || ageYears < 16 || ageYears > 100) {
      const error = new Error("Возраст: от 16 до 100");
      error.statusCode = 400;
      throw error;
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
