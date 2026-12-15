const usersRepository = require("../repositories/usersRepository");

/**
 * Определяет numeric client_id для чтения программ/метрик/тренировок.
 * Клиент всегда видит только себя. Админ может передать clientEmail или clientId.
 * Тренер и др. — по clientId в запросе.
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
      const error = new Error("Пользователь с такой почтой не найден");
      error.statusCode = 404;
      throw error;
    }
    const roles = user.roles || [];
    if (!roles.includes("CLIENT")) {
      const error = new Error("У этого пользователя нет роли клиента");
      error.statusCode = 400;
      throw error;
    }
    return Number(user.id);
  }

  const idCandidate =
    requestedClientId !== undefined && requestedClientId !== null && String(requestedClientId).trim() !== ""
      ? Number(requestedClientId)
      : NaN;

  if (!Number.isFinite(idCandidate)) {
    const error = new Error("Укажите почту клиента или clientId");
    error.statusCode = 400;
    throw error;
  }

  return idCandidate;
}

module.exports = {
  resolveClientIdForRead,
};
