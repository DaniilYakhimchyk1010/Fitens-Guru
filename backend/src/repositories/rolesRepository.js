const pool = require("../db/pool");

async function getAllRoles() {
  const { rows } = await pool.query(
    "SELECT id, code, name, created_at FROM roles ORDER BY id"
  );
  return rows;
}

module.exports = { getAllRoles };
