const adminClientService = require("../services/adminClientService");

async function getClientOverview(req, res, next) {
  try {
    const data = await adminClientService.getClientOverview(
      req.user,
      req.params.clientId
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function getClientChat(req, res, next) {
  try {
    const data = await adminClientService.getClientChat(
      req.user,
      req.params.clientId
    );
    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getClientOverview,
  getClientChat,
};
