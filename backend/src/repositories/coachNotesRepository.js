const pool = require("../db/pool");

async function listByCoachId(coachId) {
  const { rows } = await pool.query(
    `
      SELECT id, coach_id, title, body, created_at, updated_at
      FROM coach_notes
      WHERE coach_id = $1
      ORDER BY updated_at DESC, id DESC
      LIMIT 100
    `,
    [coachId]
  );
  return rows;
}

async function createNote(payload) {
  const { rows } = await pool.query(
    `
      INSERT INTO coach_notes (coach_id, title, body)
      VALUES ($1, $2, $3)
      RETURNING id, coach_id, title, body, created_at, updated_at
    `,
    [payload.coachId, payload.title, payload.body]
  );
  return rows[0];
}

async function updateNote(noteId, coachId, fields) {
  const { rows } = await pool.query(
    `
      UPDATE coach_notes
      SET
        title = COALESCE($3, title),
        body = COALESCE($4, body),
        updated_at = NOW()
      WHERE id = $1 AND coach_id = $2
      RETURNING id, coach_id, title, body, created_at, updated_at
    `,
    [noteId, coachId, fields.title ?? null, fields.body ?? null]
  );
  return rows[0] || null;
}

async function deleteNote(noteId, coachId) {
  const { rowCount } = await pool.query(
    `DELETE FROM coach_notes WHERE id = $1 AND coach_id = $2`,
    [noteId, coachId]
  );
  return rowCount > 0;
}

module.exports = {
  listByCoachId,
  createNote,
  updateNote,
  deleteNote,
};
