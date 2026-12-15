const adminCoachService = require("../services/adminCoachService");

async function getCoachOverview(req, res, next) {
  try {
    const data = await adminCoachService.getCoachOverview(req.user, req.params.coachId);
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getCoachChat(req, res, next) {
  try {
    const data = await adminCoachService.getCoachChat(
      req.user,
      req.params.coachId,
      req.params.clientId
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getCoachOverview,
  getCoachChat,
};
