const metricsService = require("../services/metricsService");
const strengthProgressService = require("../services/strengthProgressService");

async function getClientMetrics(req, res) {
  const metrics = await metricsService.listClientMetrics({
    requestedClientId: req.query.clientId,
    requestedClientEmail: req.query.clientEmail,
    actorUserId: req.user.id,
    actorRoles: req.user.roles,
  });
  res.json(metrics);
}

async function postClientMetric(req, res) {
  const createdMetric = await metricsService.createClientMetric(req.body, req.user);
  res.status(201).json(createdMetric);
}

async function getStrengthProgress(req, res) {
  const data = await strengthProgressService.getStrengthProgress({
    requestedClientId: req.query.clientId,
    requestedClientEmail: req.query.clientEmail,
    actorUserId: req.user.id,
    actorRoles: req.user.roles,
  });
  res.json(data);
}

module.exports = {
  getStrengthProgress,
  getClientMetrics,
  postClientMetric,
};
