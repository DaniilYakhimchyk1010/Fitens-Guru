const { prisma, toDbDate, toId, toPgRow } = require("../db/prisma");

const mapProgram = (row) => toPgRow(row, ["starts_on", "ends_on"]);

async function getClientPrograms(clientId) {
  const rows = await prisma.client_programs.findMany({
    where: { client_id: toId(clientId) },
    omit: { updated_at: true },
    orderBy: { id: "desc" },
  });
  return rows.map(mapProgram);
}

async function getClientIdByProgramId(programId) {
  const row = await prisma.client_programs.findUnique({ where: { id: toId(programId) }, select: { client_id: true } });
  return row?.client_id ?? null;
}

async function createClientProgram(payload) {
  const row = await prisma.client_programs.create({
    data: {
      client_id: toId(payload.clientId),
      coach_id: payload.coachId ? toId(payload.coachId) : null,
      name: payload.name,
      status: payload.status || "draft",
      starts_on: toDbDate(payload.startsOn || null),
      ends_on: toDbDate(payload.endsOn || null),
    },
    omit: { updated_at: true },
  });
  return mapProgram(row);
}

/** Пустые поля не меняются. */
async function updateClientProgram(programId, payload) {
  const [row] = await prisma.client_programs.updateManyAndReturn({
    where: { id: toId(programId) },
    data: {
      name: payload.name || undefined,
      status: payload.status || undefined,
      starts_on: toDbDate(payload.startsOn || undefined),
      ends_on: toDbDate(payload.endsOn || undefined),
      updated_at: new Date(),
    },
  });
  return mapProgram(row);
}

async function deleteClientProgram(programId) {
  const where = { id: toId(programId) };
  const row = await prisma.client_programs.findUnique({ where });
  if (!row) return null;
  const { count } = await prisma.client_programs.deleteMany({ where });
  return count > 0 ? mapProgram(row) : null;
}

module.exports = {
  getClientPrograms,
  getClientIdByProgramId,
  createClientProgram,
  updateClientProgram,
  deleteClientProgram,
};
