const coachClientsService = require("../services/coachClientsService");

async function postCoachClient(req, res, next) {
  try {
    const result = await coachClientsService.assignClient(req.body);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

async function getMyClients(req, res, next) {
  try {
    const clients = await coachClientsService.listMyClients(req.user.id);
    res.json(clients);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  postCoachClient,
  getMyClients,
};
