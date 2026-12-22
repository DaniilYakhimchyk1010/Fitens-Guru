const { prisma, toPgRow } = require("../db/prisma");

async function getAllRoles() {
  const roles = await prisma.roles.findMany({ orderBy: { id: "asc" } });
  return roles.map((role) => toPgRow(role));
}

module.exports = { getAllRoles };
