const rolesRepository = require("../repositories/rolesRepository");

async function listRoles() {
  return rolesRepository.getAllRoles();
}

module.exports = { listRoles };
