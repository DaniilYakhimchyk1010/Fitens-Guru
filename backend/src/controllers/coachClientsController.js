const coachClientsService = require("../services/coachClientsService");

async function postCoachClient(req, res) {
  const result = await coachClientsService.assignClient(req.body);
  res.status(201).json(result);
}

async function getMyClients(req, res) {
  const clients = await coachClientsService.listMyClients(req.user.id);
  res.json(clients);
}

module.exports = {
  postCoachClient,
  getMyClients,
};
