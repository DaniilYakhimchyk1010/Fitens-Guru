const coachClientsRepository = require("../repositories/coachClientsRepository");
const coachCapacityService = require("./coachCapacityService");
const httpError = require("../utils/httpError");

async function assignClient(data) {
  if (!data.coachId || !data.clientId) {
    throw httpError(400, "coachId and clientId are required");
  }

  const coachId = Number(data.coachId);
  const clientId = Number(data.clientId);
  if (coachId === clientId) {
    throw httpError(400, "coachId and clientId must be different");
  }

  const coachIsCoach = await coachClientsRepository.userHasRole(coachId, "COACH");
  if (!coachIsCoach) {
    throw httpError(400, "Selected coach user does not have COACH role");
  }

  const clientIsClient = await coachClientsRepository.userHasRole(clientId, "CLIENT");
  if (!clientIsClient) {
    throw httpError(400, "Selected client user does not have CLIENT role");
  }

  // Учитывает лимит тренера: набран — 409 «Тренер сейчас занят».
  const capacity = await coachCapacityService.assignClient(coachId, clientId);
  // Назначение администратором оформляется как сотрудничество: у клиента остаётся история,
  // а после 7 дней работы он сможет оставить проверенный отзыв.
  await require("./engagementsService").ensureActiveForAdminAssignment(coachId, clientId);
  return { success: true, capacity };
}

async function listMyClients(coachId) {
  return coachClientsRepository.getCoachClients(coachId);
}

module.exports = {
  assignClient,
  listMyClients,
};
