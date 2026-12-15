const coachClientsRepository = require("../repositories/coachClientsRepository");
const coachCapacityService = require("./coachCapacityService");

async function assignClient(data) {
  if (!data.coachId || !data.clientId) {
    const error = new Error("coachId and clientId are required");
    error.statusCode = 400;
    throw error;
  }

  const coachId = Number(data.coachId);
  const clientId = Number(data.clientId);
  if (coachId === clientId) {
    const error = new Error("coachId and clientId must be different");
    error.statusCode = 400;
    throw error;
  }

  const coachIsCoach = await coachClientsRepository.userHasRole(coachId, "COACH");
  if (!coachIsCoach) {
    const error = new Error("Selected coach user does not have COACH role");
    error.statusCode = 400;
    throw error;
  }

  const clientIsClient = await coachClientsRepository.userHasRole(clientId, "CLIENT");
  if (!clientIsClient) {
    const error = new Error("Selected client user does not have CLIENT role");
    error.statusCode = 400;
    throw error;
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
