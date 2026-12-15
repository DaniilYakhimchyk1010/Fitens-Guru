const metricsService = require("../services/metricsService");
const strengthProgressService = require("../services/strengthProgressService");

async function getClientMetrics(req, res, next) {
  try {
    const metrics = await metricsService.listClientMetrics({
      requestedClientId: req.query.clientId,
      requestedClientEmail: req.query.clientEmail,
      actorUserId: req.user.id,
      actorRoles: req.user.roles,
    });
    res.json(metrics);
  } catch (error) {
    next(error);
  }
}

async function postClientMetric(req, res, next) {
  try {
    const createdMetric = await metricsService.createClientMetric(req.body, req.user);
    res.status(201).json(createdMetric);
  } catch (error) {
    next(error);
  }
}

async function getStrengthProgress(req, res, next) {
  try {
    const data = await strengthProgressService.getStrengthProgress({
      requestedClientId: req.query.clientId,
      requestedClientEmail: req.query.clientEmail,
      actorUserId: req.user.id,
      actorRoles: req.user.roles,
    });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getStrengthProgress,
  getClientMetrics,
  postClientMetric,
};
