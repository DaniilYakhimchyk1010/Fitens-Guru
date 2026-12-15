const metricsRepository = require("../repositories/metricsRepository");
const authRepository = require("../repositories/authRepository");
const { resolveClientIdForRead } = require("./clientReadScope");
const { optionalNonNegativeInt } = require("../utils/nonNegativeInt");
const {
  normalizeDbDate,
  fullYearsBetween,
  todayIsoLocal,
} = require("../utils/birthDateAge");

async function listClientMetrics(params) {
  const clientId = await resolveClientIdForRead(params);
  return metricsRepository.getClientMetrics(clientId);
}

async function createClientMetric(data, actor) {
  const isClient = actor.roles.includes("CLIENT");
  if (!isClient) {
    const error = new Error("Only client can add own metrics");
    error.statusCode = 403;
    throw error;
  }

  const user = await authRepository.getUserById(actor.id);
  const metricDateRaw =
    data.metricDate != null && String(data.metricDate).trim() !== ""
      ? String(data.metricDate).trim().slice(0, 10)
      : null;
  const refIso = metricDateRaw || todayIsoLocal();

  let ageYears =
    data.ageYears != null && String(data.ageYears).trim() !== ""
      ? Number(data.ageYears)
      : null;
  if (!Number.isFinite(ageYears)) ageYears = null;

  const birthIso = normalizeDbDate(user?.birth_date);
  if (ageYears == null && birthIso) {
    ageYears = fullYearsBetween(birthIso, refIso);
  }

  return metricsRepository.createClientMetric({
    clientId: actor.id,
    metricDate: metricDateRaw,
    ageYears,
    heightCm: optionalNonNegativeInt(data.heightCm, "Рост"),
    weightKg: optionalNonNegativeInt(data.weightKg, "Вес"),
    chestCm: optionalNonNegativeInt(data.chestCm, "Грудь"),
    waistCm: optionalNonNegativeInt(data.waistCm, "Талия"),
    hipsCm: optionalNonNegativeInt(data.hipsCm, "Бёдра"),
    note: data.note ?? null,
  });
}

async function updateLatestAgeYearsForClient(clientId, ageYears) {
  return metricsRepository.updateLatestAgeYearsForClient(clientId, ageYears);
}

module.exports = {
  listClientMetrics,
  createClientMetric,
  updateLatestAgeYearsForClient,
};
