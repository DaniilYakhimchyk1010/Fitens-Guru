const adminCoachService = require("../services/adminCoachService");

async function getCoachOverview(req, res) {
  const data = await adminCoachService.getCoachOverview(req.user, req.params.coachId);
  res.json(data);
}

async function getCoachChat(req, res) {
  const data = await adminCoachService.getCoachChat(
    req.user,
    req.params.coachId,
    req.params.clientId
  );
  res.json(data);
}

module.exports = {
  getCoachOverview,
  getCoachChat,
};
