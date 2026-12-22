const { prisma, toId, toPgRow } = require("../db/prisma");

async function listByCoachId(coachId) {
  const rows = await prisma.coach_notes.findMany({
    where: { coach_id: toId(coachId) },
    orderBy: [{ updated_at: "desc" }, { id: "desc" }],
    take: 100,
  });
  return rows.map((row) => toPgRow(row));
}

async function createNote({ coachId, title, body }) {
  return toPgRow(await prisma.coach_notes.create({ data: { coach_id: toId(coachId), title, body } }));
}

/** Поле null или undefined не меняется. Чужая или удалённая заметка → null. */
async function updateNote(noteId, coachId, { title, body }) {
  const [row] = await prisma.coach_notes.updateManyAndReturn({
    where: { id: toId(noteId), coach_id: toId(coachId) },
    data: { title: title ?? undefined, body: body ?? undefined, updated_at: new Date() },
  });
  return toPgRow(row);
}

async function deleteNote(noteId, coachId) {
  const { count } = await prisma.coach_notes.deleteMany({
    where: { id: toId(noteId), coach_id: toId(coachId) },
  });
  return count > 0;
}

module.exports = {
  listByCoachId,
  createNote,
  updateNote,
  deleteNote,
};
