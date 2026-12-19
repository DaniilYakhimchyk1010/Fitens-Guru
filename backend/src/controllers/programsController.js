const programsService = require("../services/programsService");

async function getClientPrograms(req, res) {
  const programs = await programsService.listClientPrograms({
    requestedClientId: req.query.clientId,
    requestedClientEmail: req.query.clientEmail,
    actorUserId: req.user.id,
    actorRoles: req.user.roles,
  });
  res.json(programs);
}

async function postClientProgram(req, res) {
  const createdProgram = await programsService.createClientProgram(req.body, req.user);
  res.status(201).json(createdProgram);
}

async function patchClientProgram(req, res) {
  const updatedProgram = await programsService.updateClientProgram(
    req.params.id,
    req.body,
    req.user
  );
  res.json(updatedProgram);
}

async function deleteClientProgram(req, res) {
  const deletedProgram = await programsService.deleteClientProgram(req.params.id, req.user);
  res.json(deletedProgram);
}

module.exports = {
  getClientPrograms,
  postClientProgram,
  patchClientProgram,
  deleteClientProgram,
};
