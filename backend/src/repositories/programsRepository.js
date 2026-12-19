const pool = require("../db/pool");
const { prisma, toId } = require("../db/prisma");

async function getClientPrograms(clientId) {
  const query = `
    SELECT id, client_id, coach_id, template_id, name, status, starts_on, ends_on, created_at
    FROM client_programs
    WHERE client_id = $1
    ORDER BY id DESC
  `;
  const { rows } = await pool.query(query, [clientId]);
  return rows;
}

async function getClientIdByProgramId(programId) {
  const row = await prisma.client_programs.findUnique({ where: { id: toId(programId) }, select: { client_id: true } });
  return row?.client_id ?? null;
}

async function createClientProgram(payload) {
  const query = `
    INSERT INTO client_programs (client_id, coach_id, template_id, name, status, starts_on, ends_on)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, client_id, coach_id, template_id, name, status, starts_on, ends_on, created_at
  `;
  const values = [
    payload.clientId,
    payload.coachId || null,
    payload.templateId || null,
    payload.name,
    payload.status || "draft",
    payload.startsOn || null,
    payload.endsOn || null,
  ];
  const { rows } = await pool.query(query, values);
  return rows[0];
}

async function updateClientProgram(programId, payload) {
  const query = `
    UPDATE client_programs
    SET
      name = COALESCE($2, name),
      status = COALESCE($3, status),
      starts_on = COALESCE($4, starts_on),
      ends_on = COALESCE($5, ends_on),
      updated_at = NOW()
    WHERE id = $1
    RETURNING id, client_id, coach_id, template_id, name, status, starts_on, ends_on, created_at, updated_at
  `;

  const values = [
    programId,
    payload.name || null,
    payload.status || null,
    payload.startsOn || null,
    payload.endsOn || null,
  ];
  const { rows } = await pool.query(query, values);
  return rows[0] || null;
}

async function deleteClientProgram(programId) {
  const { rows } = await pool.query(
    `
      DELETE FROM client_programs
      WHERE id = $1
      RETURNING id, client_id, coach_id, template_id, name, status, starts_on, ends_on, created_at, updated_at
    `,
    [programId]
  );
  return rows[0] || null;
}

module.exports = {
  getClientPrograms,
  getClientIdByProgramId,
  createClientProgram,
  updateClientProgram,
  deleteClientProgram,
};
