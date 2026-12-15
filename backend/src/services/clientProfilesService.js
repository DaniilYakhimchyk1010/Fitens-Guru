const clientProfilesRepository = require("../repositories/clientProfilesRepository");
const authRepository = require("../repositories/authRepository");
const { assertReasonableBirthDateForPatch, normalizeDbDate } = require("../utils/birthDateAge");
const { normalizeMediaUrl } = require("../utils/mediaUrl");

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
    const error = new Error("Профиль не найден");
    error.statusCode = 404;
    throw error;
  }
  return mapClientProfile(row);
}

async function updateMyClientProfile(userId, data) {
  const firstName = String(data.firstName || "").trim();
  const lastName = String(data.lastName || "").trim();
  if (!firstName || !lastName) {
    const error = new Error("Укажите имя и фамилию");
    error.statusCode = 400;
    throw error;
  }

  const birthRaw = String(data.birthDate || "").trim().slice(0, 10);
  if (!birthRaw) {
    const error = new Error("Укажите дату рождения");
    error.statusCode = 400;
    throw error;
  }
  assertReasonableBirthDateForPatch(birthRaw);

  let heightCm;
  if (data.heightCm !== undefined && data.heightCm !== null && String(data.heightCm).trim() !== "") {
    heightCm = Number(data.heightCm);
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250) {
      const error = new Error("Рост: от 100 до 250 см");
      error.statusCode = 400;
      throw error;
    }
  }

  let weightKg;
  if (data.weightKg !== undefined && data.weightKg !== null && String(data.weightKg).trim() !== "") {
    weightKg = Number(data.weightKg);
    if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300) {
      const error = new Error("Вес: от 30 до 300 кг");
      error.statusCode = 400;
      throw error;
    }
  }

  const trainingGoal = String(data.trainingGoal ?? "").trim();

  await authRepository.updateUserProfile(userId, {
    firstName,
    lastName,
    birthDate: birthRaw,
  });

  await clientProfilesRepository.upsertClientProfile(userId, {
    photoUrl: data.photoUrl,
    trainingGoal,
    heightCm,
    weightKg,
  });

  return getMyClientProfile(userId);
}

module.exports = {
  getMyClientProfile,
  updateMyClientProfile,
};
