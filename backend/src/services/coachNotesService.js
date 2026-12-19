const coachNotesRepository = require("../repositories/coachNotesRepository");
const httpError = require("../utils/httpError");

function mapNote(row) {
  if (!row) return null;
  return {
    id: row.id,
    coachId: row.coach_id,
    title: row.title,
    body: row.body,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listNotes(actor) {
  if (!actor.roles.includes("COACH")) {
    throw httpError(403, "Нет доступа");
  }
  const rows = await coachNotesRepository.listByCoachId(Number(actor.id));
  return { items: rows.map(mapNote) };
}

async function createNote(actor, body) {
  if (!actor.roles.includes("COACH")) {
    throw httpError(403, "Нет доступа");
  }
  const title = String(body?.title || "").trim().slice(0, 200);
  const text = String(body?.body || "").trim();
  if (!text && !title) {
    throw httpError(400, "Введите текст заметки");
  }
  const row = await coachNotesRepository.createNote({
    coachId: Number(actor.id),
    title: title || "Без названия",
    body: text,
  });
  return mapNote(row);
}

async function updateNote(actor, noteId, body) {
  if (!actor.roles.includes("COACH")) {
    throw httpError(403, "Нет доступа");
  }
  const title =
    body?.title !== undefined ? String(body.title || "").trim().slice(0, 200) : undefined;
  const text = body?.body !== undefined ? String(body.body || "").trim() : undefined;
  const row = await coachNotesRepository.updateNote(Number(noteId), Number(actor.id), {
    title: title === undefined ? null : title || "Без названия",
    body: text === undefined ? null : text,
  });
  if (!row) {
    throw httpError(404, "Заметка не найдена");
  }
  return mapNote(row);
}

async function removeNote(actor, noteId) {
  if (!actor.roles.includes("COACH")) {
    throw httpError(403, "Нет доступа");
  }
  const ok = await coachNotesRepository.deleteNote(Number(noteId), Number(actor.id));
  if (!ok) {
    throw httpError(404, "Заметка не найдена");
  }
  return { success: true };
}

module.exports = {
  listNotes,
  createNote,
  updateNote,
  removeNote,
};
