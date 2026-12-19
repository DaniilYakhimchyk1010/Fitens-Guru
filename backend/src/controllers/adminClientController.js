const adminClientService = require("../services/adminClientService");

async function getClientOverview(req, res) {
  const data = await adminClientService.getClientOverview(
    req.user,
    req.params.clientId
  );
  res.json(data);
}

async function getClientChat(req, res) {
  const data = await adminClientService.getClientChat(
    req.user,
    req.params.clientId
  );
  res.json(data);
}

module.exports = {
  getClientOverview,
  getClientChat,
};
