const clientProfilesRepository = require("../repositories/clientProfilesRepository");
const authRepository = require("../repositories/authRepository");
const { assertReasonableBirthDateForPatch, normalizeDbDate } = require("../utils/birthDateAge");
const { normalizeMediaUrl } = require("../utils/mediaUrl");
const httpError = require("../utils/httpError");
const { bodyHeight, bodyWeight } = require("../utils/nonNegativeInt");
const metricsService = require("./metricsService");

function mapClientProfile(row) {
  if (!row) return null;
  return {
    id: Number(row.user_id),
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: normalizeDbDate(row.birth_date),
    gender: row.gender || null,
    photoUrl: normalizeMediaUrl(row.photo_url),
    trainingGoal: row.training_goal != null ? String(row.training_goal) : "",
    heightCm: row.height_cm != null ? Number(row.height_cm) : null,
    weightKg: row.weight_kg != null ? Number(row.weight_kg) : null,
    updatedAt: row.updated_at || null,
  };
}

async function getMyClientProfile(userId) {
  const row = await clientProfilesRepository.getClientProfile(userId);
  if (!row) {
    throw httpError(404, "Профиль не найден");
  }
  return mapClientProfile(row);
}

async function updateMyClientProfile(userId, data) {
  const firstName = String(data.firstName || "").trim();
  const lastName = String(data.lastName || "").trim();
  if (!firstName || !lastName) {
    throw httpError(400, "Укажите имя и фамилию");
  }

  const birthRaw = String(data.birthDate || "").trim().slice(0, 10);
  if (!birthRaw) {
    throw httpError(400, "Укажите дату рождения");
  }
  assertReasonableBirthDateForPatch(birthRaw);

  const heightCm = bodyHeight(data.heightCm);
  const weightKg = bodyWeight(data.weightKg);

  const trainingGoal = String(data.trainingGoal ?? "").trim();

  await authRepository.updateUserProfile(userId, {
    firstName,
    lastName,
    birthDate: birthRaw,
  });

  await clientProfilesRepository.upsertClientProfile(userId, {
    photoUrl: data.photoUrl,
    trainingGoal,
  });

  // Рост и вес хранит журнал замеров: новое значение из профиля — это новый замер,
  // а профиль обновится от него же (см. metricsRepository.createClientMetric).
  const before = await getMyClientProfile(userId);
  const changed = {
    heightCm: heightCm !== before.heightCm ? heightCm : null,
    weightKg: weightKg !== before.weightKg ? weightKg : null,
  };
  if (changed.heightCm != null || changed.weightKg != null) {
    await metricsService.createClientMetric(changed, { id: userId, roles: ["CLIENT"] });
  }

  return getMyClientProfile(userId);
}

module.exports = {
  getMyClientProfile,
  updateMyClientProfile,
};
