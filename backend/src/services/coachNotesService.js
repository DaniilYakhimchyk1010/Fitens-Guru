const coachNotesRepository = require("../repositories/coachNotesRepository");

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
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }
  const rows = await coachNotesRepository.listByCoachId(Number(actor.id));
  return { items: rows.map(mapNote) };
}

async function createNote(actor, body) {
  if (!actor.roles.includes("COACH")) {
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }
  const title = String(body?.title || "").trim().slice(0, 200);
  const text = String(body?.body || "").trim();
  if (!text && !title) {
    const error = new Error("Введите текст заметки");
    error.statusCode = 400;
    throw error;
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
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }
  const title =
    body?.title !== undefined ? String(body.title || "").trim().slice(0, 200) : undefined;
  const text = body?.body !== undefined ? String(body.body || "").trim() : undefined;
  const row = await coachNotesRepository.updateNote(Number(noteId), Number(actor.id), {
    title: title === undefined ? null : title || "Без названия",
    body: text === undefined ? null : text,
  });
  if (!row) {
    const error = new Error("Заметка не найдена");
    error.statusCode = 404;
    throw error;
  }
  return mapNote(row);
}

async function removeNote(actor, noteId) {
  if (!actor.roles.includes("COACH")) {
    const error = new Error("Forbidden");
    error.statusCode = 403;
    throw error;
  }
  const ok = await coachNotesRepository.deleteNote(Number(noteId), Number(actor.id));
  if (!ok) {
    const error = new Error("Заметка не найдена");
    error.statusCode = 404;
    throw error;
  }
  return { success: true };
}

module.exports = {
  listNotes,
  createNote,
  updateNote,
  removeNote,
};
