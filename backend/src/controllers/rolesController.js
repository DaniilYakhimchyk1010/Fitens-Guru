const rolesService = require("../services/rolesService");

async function getRoles(req, res, next) {
  try {
    const roles = await rolesService.listRoles();
    res.json(roles);
  } catch (error) {
    next(error);
  }
}

module.exports = { getRoles };
