const programsRepository = require("../repositories/programsRepository");
const workoutTodosRepository = require("../repositories/workoutTodosRepository");
const notificationsService = require("./notificationsService");
const { assertManagesClient, resolveClientIdForRead } = require("./clientReadScope");
const { assertClientFeature } = require("./clientAccess");
const httpError = require("../utils/httpError");

async function listClientPrograms(params) {
  const clientId = await resolveClientIdForRead(params);
  return programsRepository.getClientPrograms(clientId);
}

async function assertManagesProgram(programId, actor) {
  const clientId = await programsRepository.getClientIdByProgramId(programId);
  if (clientId == null) throw httpError(404, "Program not found");
  await assertManagesClient(actor, clientId);
}

async function createClientProgram(data, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    throw httpError(403, "Only coach can create training programs");
  }

  if (!data.clientId || !data.name) {
    throw httpError(400, "clientId and name are required");
  }
  await assertManagesClient(actor, data.clientId);
  if (!isAdmin) await assertClientFeature(data.clientId, "training");

  const created = await programsRepository.createClientProgram({
    ...data,
    coachId: isCoach ? actor.id : data.coachId || null,
  });
  await notificationsService.notifyProgramAdded(Number(data.clientId), created.name);
  return created;
}

async function updateClientProgram(programId, data, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    throw httpError(403, "Only coach can update training programs");
  }

  await assertManagesProgram(programId, actor);

  const updated = await programsRepository.updateClientProgram(programId, data);
  if (!updated) {
    throw httpError(404, "Program not found");
  }
  await notificationsService.notifyProgramUpdated(Number(updated.client_id), updated.name);
  await workoutTodosRepository.closeOpenTasksForProgram(Number(updated.id));
  return updated;
}

async function deleteClientProgram(programId, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    throw httpError(403, "Only coach can delete training programs");
  }

  await assertManagesProgram(programId, actor);

  const deleted = await programsRepository.deleteClientProgram(programId);
  if (!deleted) {
    throw httpError(404, "Program not found");
  }
  await notificationsService.notifyProgramRemoved(Number(deleted.client_id), deleted.name);
  return deleted;
}

module.exports = {
  listClientPrograms,
  createClientProgram,
  updateClientProgram,
  deleteClientProgram,
};
