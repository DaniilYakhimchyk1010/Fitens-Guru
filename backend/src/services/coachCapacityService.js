const coachCapacityRepository = require("../repositories/coachCapacityRepository");
const notificationsService = require("./notificationsService");

/**
 * Набор клиентов тренера.
 *
 * Тренер сам задаёт, сколько клиентов готов вести одновременно (client_limit, 1–200).
 * Пока клиентов меньше лимита — «Принимает клиентов»; набран лимит — «Пока занят»:
 * карточка остаётся в каталоге с этой пометкой, а назначить нового клиента нельзя,
 * пока тренер не увеличит лимит или кто-то из клиентов не уйдёт.
 */
const LIMIT_MIN = 1;
const LIMIT_MAX = 200;

function httpError(statusCode, message, extra = {}) {
  return Object.assign(new Error(message), { statusCode }, extra);
}

function mapCapacity({ limit, activeClients }) {
  const slotsLeft = Math.max(0, limit - activeClients);
  return { limit, activeClients, slotsLeft, isBusy: slotsLeft === 0 };
}

function parseLimit(value) {
  const raw = typeof value === "string" ? value.trim() : value;
  const limit = Number(raw);
  if (raw === "" || raw === null || raw === undefined || !Number.isInteger(limit)) {
    throw httpError(400, "Укажите лимит клиентов целым числом");
  }
  if (limit < LIMIT_MIN || limit > LIMIT_MAX) {
    throw httpError(400, `Лимит клиентов — от ${LIMIT_MIN} до ${LIMIT_MAX}`);
  }
  return limit;
}

function busyError(capacity) {
  return httpError(
    409,
    `Тренер сейчас занят: набран лимит ${capacity.limit} ${pluralClients(capacity.limit)}. Выберите другого тренера.`,
    { code: "COACH_BUSY" }
  );
}

function pluralClients(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "клиент";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "клиента";
  return "клиентов";
}

async function getCapacity(coachId) {
  return mapCapacity(await coachCapacityRepository.getCapacity(coachId));
}

/** Тренер меняет свой лимит. Уменьшить ниже текущего числа клиентов можно: никого не выгоняем,
 *  просто новые не придут, пока клиентов не станет меньше лимита. */
async function setMyLimit(actor, body = {}) {
  const limit = parseLimit(body.limit);
  const ok = await coachCapacityRepository.setClientLimit(actor.id, limit);
  if (!ok) throw httpError(404, "Карточка тренера не найдена");
  return getCapacity(actor.id);
}

/** Проверка до создания связей (например, при регистрации клиента с выбранным тренером). */
async function assertHasSlot(coachId) {
  const capacity = await getCapacity(coachId);
  if (capacity.isBusy) throw busyError(capacity);
  return capacity;
}

/**
 * Назначает клиента тренеру с учётом лимита. Если этим назначением лимит набран —
 * сообщает тренеру, что карточка помечена «Пока занят».
 */
async function assignClient(coachId, clientId) {
  const result = await coachCapacityRepository.assignWithinLimit(coachId, clientId);
  const capacity = mapCapacity(result);
  if (!result.assigned) throw busyError(capacity);
  if (!result.alreadyAssigned) {
    await notificationsService.notifyCoachClientAssigned(coachId, clientId);
    if (capacity.isBusy) {
      await notificationsService.notifyCoachLimitReached(coachId, capacity.limit);
    }
  }
  return capacity;
}

module.exports = {
  LIMIT_MIN,
  LIMIT_MAX,
  mapCapacity,
  getCapacity,
  setMyLimit,
  assertHasSlot,
  assignClient,
};
