const metricsRepository = require("../repositories/metricsRepository");
const authRepository = require("../repositories/authRepository");
const { resolveClientIdForRead } = require("./clientReadScope");
const { optionalNonNegativeDecimal, bodyHeight, bodyWeight } = require("../utils/nonNegativeInt");
const {
  normalizeDbDate,
  fullYearsBetween,
  todayIsoLocal,
} = require("../utils/birthDateAge");
const httpError = require("../utils/httpError");

async function listClientMetrics(params) {
  const clientId = await resolveClientIdForRead(params);
  return metricsRepository.getClientMetrics(clientId);
}

async function createClientMetric(data, actor) {
  const isClient = actor.roles.includes("CLIENT");
  if (!isClient) {
    throw httpError(403, "Замеры добавляет сам клиент");
  }

  const user = await authRepository.getUserById(actor.id);
  const metricDateRaw =
    data.metricDate != null && String(data.metricDate).trim() !== ""
      ? String(data.metricDate).trim().slice(0, 10)
      : null;
  const refIso = metricDateRaw || todayIsoLocal();

  let age =
    data.age != null && String(data.age).trim() !== ""
      ? Number(data.age)
      : null;
  if (!Number.isFinite(age)) age = null;

  const birthIso = normalizeDbDate(user?.birth_date);
  if (age == null && birthIso) {
    age = fullYearsBetween(birthIso, refIso);
  }

  return metricsRepository.createClientMetric({
    clientId: actor.id,
    metricDate: metricDateRaw,
    age,
    height: bodyHeight(data.height),
    weight: bodyWeight(data.weight),
    chest: optionalNonNegativeDecimal(data.chest, "Грудь", 999),
    waist: optionalNonNegativeDecimal(data.waist, "Талия", 999),
    hips: optionalNonNegativeDecimal(data.hips, "Бёдра", 999),
    note: data.note ?? null,
  });
}

async function updateLatestAgeForClient(clientId, age) {
  return metricsRepository.updateLatestAgeForClient(clientId, age);
}

module.exports = {
  listClientMetrics,
  createClientMetric,
  updateLatestAgeForClient,
};
