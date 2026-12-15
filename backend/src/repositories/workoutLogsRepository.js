const pool = require("../db/pool");

/** Записать (или исправить) выполнение задания за день. */
async function upsertLog({ clientId, taskId, exerciseId, exerciseName, performedOn, weightKg, sets, reps }) {
  await pool.query(
    `
      INSERT INTO workout_logs (client_id, task_id, exercise_id, exercise_name, performed_on, weight_kg, sets, reps)
      VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8)
      ON CONFLICT (task_id, performed_on) DO UPDATE
      SET weight_kg = EXCLUDED.weight_kg, sets = EXCLUDED.sets, reps = EXCLUDED.reps,
          exercise_id = EXCLUDED.exercise_id, exercise_name = EXCLUDED.exercise_name
    `,
    [clientId, taskId, exerciseId, exerciseName, performedOn, weightKg, sets, reps]
  );
}

/** Снять отметку: за конкретный день или, если день не передан, последнюю. */
async function deleteLog(taskId, performedOn) {
  if (performedOn) {
    await pool.query(`DELETE FROM workout_logs WHERE task_id = $1 AND performed_on = $2::date`, [taskId, performedOn]);
    return;
  }
  await pool.query(
    `DELETE FROM workout_logs WHERE id = (
       SELECT id FROM workout_logs WHERE task_id = $1 ORDER BY performed_on DESC, id DESC LIMIT 1
     )`,
    [taskId]
  );
}

async function listForClient(clientId) {
  const { rows } = await pool.query(
    `
      SELECT l.exercise_id, l.exercise_name, to_char(l.performed_on, 'YYYY-MM-DD') AS performed_on,
             l.weight_kg, l.sets, l.reps,
             e.muscle_group, e.load_type
      FROM workout_logs l
      LEFT JOIN exercises e ON e.id = l.exercise_id
      WHERE l.client_id = $1
      ORDER BY l.performed_on ASC, l.id ASC
    `,
    [clientId]
  );
  return rows;
}

module.exports = { upsertLog, deleteLog, listForClient };
