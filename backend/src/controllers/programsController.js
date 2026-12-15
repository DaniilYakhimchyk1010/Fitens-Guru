const programsService = require("../services/programsService");

async function getClientPrograms(req, res, next) {
  try {
    const programs = await programsService.listClientPrograms({
      requestedClientId: req.query.clientId,
      requestedClientEmail: req.query.clientEmail,
      actorUserId: req.user.id,
      actorRoles: req.user.roles,
    });
    res.json(programs);
  } catch (error) {
    next(error);
  }
}

async function postClientProgram(req, res, next) {
  try {
    const createdProgram = await programsService.createClientProgram(req.body, req.user);
    res.status(201).json(createdProgram);
  } catch (error) {
    next(error);
  }
}

async function patchClientProgram(req, res, next) {
  try {
    const updatedProgram = await programsService.updateClientProgram(
      req.params.id,
      req.body,
      req.user
    );
    res.json(updatedProgram);
  } catch (error) {
    next(error);
  }
}

async function deleteClientProgram(req, res, next) {
  try {
    const deletedProgram = await programsService.deleteClientProgram(req.params.id, req.user);
    res.json(deletedProgram);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getClientPrograms,
  postClientProgram,
  patchClientProgram,
  deleteClientProgram,
};
