const usersRepository = require("../repositories/usersRepository");
const coachClientsRepository = require("../repositories/coachClientsRepository");
const httpError = require("../utils/httpError");

/** Администратор работает с любым клиентом, тренер — только со своими. */
async function assertManagesClient(actor, clientId) {
  if (actor.roles.includes("ADMIN")) return;
  const isOwn = actor.roles.includes("COACH") && (await coachClientsRepository.coachHasClient(actor.id, clientId));
  if (!isOwn) throw httpError(403, "Это не ваш клиент");
}

/**
 * Определяет numeric client_id для чтения программ/метрик/тренировок.
 * Клиент всегда видит только себя. Админ может передать clientEmail или clientId.
 * Тренер — по clientId в запросе и только для своих клиентов.
 */
async function resolveClientIdForRead(params) {
  const { requestedClientId, requestedClientEmail, actorUserId, actorRoles } = params;

  if (actorRoles.includes("CLIENT")) {
    return Number(actorUserId);
  }

  const emailRaw =
    requestedClientEmail != null && String(requestedClientEmail).trim() !== ""
      ? String(requestedClientEmail).trim().toLowerCase()
      : "";

  if (actorRoles.includes("ADMIN") && emailRaw) {
    const user = await usersRepository.findUserByEmailWithRoles(emailRaw);
    if (!user) {
      throw httpError(404, "Пользователь с такой почтой не найден");
    }
    const roles = user.roles || [];
    if (!roles.includes("CLIENT")) {
      throw httpError(400, "У этого пользователя нет роли клиента");
    }
    return Number(user.id);
  }

  const idCandidate =
    requestedClientId !== undefined && requestedClientId !== null && String(requestedClientId).trim() !== ""
      ? Number(requestedClientId)
      : NaN;

  if (!Number.isFinite(idCandidate)) {
    throw httpError(400, "Укажите почту клиента или clientId");
  }

  await assertManagesClient({ id: actorUserId, roles: actorRoles }, idCandidate);
  return idCandidate;
}

module.exports = {
  assertManagesClient,
  resolveClientIdForRead,
};
