const pool = require("../db/pool");
const httpError = require("../utils/httpError");

const exerciseRowShape = `
        id,
        muscle_group,
        load_type,
        name,
        description,
        instruction_text,
        media_image_url,
        media_video_url,
        created_at`;

async function getAllExercises() {
  const { rows } = await pool.query(
    `
      SELECT ${exerciseRowShape.replace(/\s+/g, " ").trim()}
      FROM exercises
      ORDER BY muscle_group ASC, name ASC, id DESC
    `
  );
  return rows;
}

async function getExerciseById(id) {
  const { rows } = await pool.query(
    `
      SELECT ${exerciseRowShape.replace(/\s+/g, " ").trim()}
      FROM exercises
      WHERE id = $1
    `,
    [id]
  );
  return rows[0] || null;
}

async function createExercise(payload) {
  const { rows } = await pool.query(
    `
      INSERT INTO exercises (
        muscle_group,
        load_type,
        name,
        description,
        instruction_text,
        media_image_url,
        media_video_url
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING ${exerciseRowShape.replace(/\s+/g, " ").trim()}
    `,
    [
      payload.muscleGroup,
      payload.loadType || "weighted",
      payload.name,
      payload.description || null,
      payload.instructionText || null,
      payload.mediaImageUrl || null,
      payload.mediaVideoUrl || null,
    ]
  );
  return rows[0] || null;
}

async function updateExercise(id, patch) {
  const columns = [];
  const values = [];
  let i = 1;

  if (patch.name !== undefined) {
    columns.push(`name = $${i++}`);
    values.push(patch.name);
  }
  if (patch.muscleGroup !== undefined) {
    columns.push(`muscle_group = $${i++}`);
    values.push(patch.muscleGroup);
  }
  if (patch.loadType !== undefined) {
    columns.push(`load_type = $${i++}`);
    values.push(patch.loadType);
  }
  if (patch.description !== undefined) {
    columns.push(`description = $${i++}`);
    values.push(patch.description);
  }
  if (patch.instructionText !== undefined) {
    columns.push(`instruction_text = $${i++}`);
    values.push(patch.instructionText);
  }
  if (patch.mediaImageUrl !== undefined) {
    columns.push(`media_image_url = $${i++}`);
    values.push(patch.mediaImageUrl);
  }
  if (patch.mediaVideoUrl !== undefined) {
    columns.push(`media_video_url = $${i++}`);
    values.push(patch.mediaVideoUrl);
  }

  if (!columns.length) {
    return getExerciseById(id);
  }

  values.push(id);
  const { rows } = await pool.query(
    `
      UPDATE exercises
      SET ${columns.join(", ")}
      WHERE id = $${i}
      RETURNING ${exerciseRowShape.replace(/\s+/g, " ").trim()}
    `,
    values
  );
  return rows[0] || null;
}

async function deleteExerciseById(id) {
  try {
    const { rowCount } = await pool.query(`DELETE FROM exercises WHERE id = $1`, [id]);
    return rowCount > 0;
  } catch (e) {
    if (e.code === "23503") {
      throw httpError(
        409,
        "Упражнение нельзя удалить: оно используется в шаблоне программы или в других связанных данных."
      );
    }
    throw e;
  }
}

module.exports = {
  getAllExercises,
  getExerciseById,
  createExercise,
  updateExercise,
  deleteExerciseById,
};
