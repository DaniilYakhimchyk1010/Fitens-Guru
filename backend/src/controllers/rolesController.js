const rolesService = require("../services/rolesService");

async function getRoles(req, res) {
  const roles = await rolesService.listRoles();
  res.json(roles);
}

module.exports = { getRoles };
