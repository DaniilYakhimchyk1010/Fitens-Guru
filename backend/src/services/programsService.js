const programsRepository = require("../repositories/programsRepository");
const workoutTodosRepository = require("../repositories/workoutTodosRepository");
const notificationsService = require("./notificationsService");
const { resolveClientIdForRead } = require("./clientReadScope");

async function listClientPrograms(params) {
  const clientId = await resolveClientIdForRead(params);
  return programsRepository.getClientPrograms(clientId);
}

async function createClientProgram(data, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    const error = new Error("Only coach can create training programs");
    error.statusCode = 403;
    throw error;
  }

  if (!data.clientId || !data.name) {
    const error = new Error("clientId and name are required");
    error.statusCode = 400;
    throw error;
  }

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
    const error = new Error("Only coach can update training programs");
    error.statusCode = 403;
    throw error;
  }

  const updated = await programsRepository.updateClientProgram(programId, data);
  if (!updated) {
    const error = new Error("Program not found");
    error.statusCode = 404;
    throw error;
  }
  await notificationsService.notifyProgramUpdated(Number(updated.client_id), updated.name);
  await workoutTodosRepository.closeOpenTasksForProgram(Number(updated.id));
  return updated;
}

async function deleteClientProgram(programId, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    const error = new Error("Only coach can delete training programs");
    error.statusCode = 403;
    throw error;
  }

  const deleted = await programsRepository.deleteClientProgram(programId);
  if (!deleted) {
    const error = new Error("Program not found");
    error.statusCode = 404;
    throw error;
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
