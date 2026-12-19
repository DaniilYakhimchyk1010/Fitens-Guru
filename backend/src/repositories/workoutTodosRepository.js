const pool = require("../db/pool");

// Даты (DATE) отдаём строкой: объект Date из pg при переводе в JSON сдвигается на день из-за часового пояса.
async function getTodosByClientId(clientId) {
  const query = `
    SELECT
      t.id,
      t.client_id,
      t.program_id,
      to_char(t.valid_from, 'YYYY-MM-DD') AS valid_from,
      to_char(t.valid_until, 'YYYY-MM-DD') AS valid_until,
      t.exercise_id,
      to_char(t.planned_day, 'YYYY-MM-DD') AS planned_day,
      t.planned_weekday,
      t.title,
      t.description,
      t.exercise_name,
      e.name AS exercise_library_name,
      e.description AS exercise_library_description,
      e.instruction_text AS exercise_instruction_text,
      e.media_image_url AS exercise_media_image_url,
      e.media_video_url AS exercise_media_video_url,
      e.muscle_group AS exercise_muscle_group,
      e.load_type AS exercise_load_type,
      t.planned_weight_kg,
      t.planned_sets,
      t.planned_reps,
      t.actual_weight_kg,
      t.actual_sets,
      t.actual_reps,
      t.coach_comment,
      t.is_completed,
      t.completed_at,
      t.created_at,
      COALESCE(
        (
          SELECT JSON_AGG(
            JSON_BUILD_OBJECT(
              'id', c.id,
              'coach_id', c.coach_id,
              'comment_text', c.comment_text,
              'created_at', c.created_at
            )
            ORDER BY c.created_at DESC, c.id DESC
          )
          FROM client_task_comments c
          WHERE c.task_id = t.id
        ),
        '[]'::json
      ) AS comments,
      COALESCE(
        (
          SELECT JSON_AGG(
            JSON_BUILD_OBJECT('day', l.day, 'weight', l.weight_kg, 'sets', l.sets, 'reps', l.reps, 'details', l.set_details)
            ORDER BY l.day DESC
          )
          FROM (
            SELECT to_char(performed_on, 'YYYY-MM-DD') AS day, weight_kg, sets, reps, set_details
            FROM workout_logs
            WHERE task_id = t.id
            ORDER BY performed_on DESC
            LIMIT 60
          ) l
        ),
        '[]'::json
      ) AS logs
    FROM client_tasks t
    LEFT JOIN exercises e ON e.id = t.exercise_id
    WHERE t.client_id = $1
    ORDER BY t.planned_weekday NULLS LAST, t.planned_day NULLS LAST, t.created_at DESC, t.id DESC
  `;
  const { rows } = await pool.query(query, [clientId]);
  return rows;
}

async function getDefaultProgramIdForClient(clientId) {
  const { rows } = await pool.query(
    `
    SELECT id
    FROM client_programs
    WHERE client_id = $1
    ORDER BY id DESC
    LIMIT 1
    `,
    [clientId]
  );
  return rows[0]?.id != null ? Number(rows[0].id) : null;
}

/** Закрыть «текущую волну» задач программы: на календарных датах после valid_until старая сетка не показывается. */
async function closeOpenTasksForProgram(programId) {
  await pool.query(
    `
    UPDATE client_tasks
    SET valid_until = (CURRENT_DATE - INTERVAL '1 day')::date
    WHERE program_id = $1
      AND valid_until IS NULL
    `,
    [programId]
  );
}

async function createTodo(payload) {
  const query = `
    INSERT INTO client_tasks (
      client_id, program_id, valid_from, valid_until,
      planned_day, planned_weekday, title, description, exercise_name, exercise_id,
      planned_weight_kg, planned_sets, planned_reps
    )
    VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13)
    RETURNING
      id, client_id, program_id, valid_from, valid_until,
      exercise_id, planned_day, planned_weekday, title, description, exercise_name,
      planned_weight_kg, planned_sets, planned_reps,
      actual_weight_kg, actual_sets, actual_reps,
      coach_comment,
      is_completed, completed_at, created_at
  `;
  const values = [
    payload.clientId,
    payload.programId != null && payload.programId !== "" ? Number(payload.programId) : null,
    payload.validFrom || null,
    payload.validUntil || null,
    payload.plannedDay || null,
    payload.plannedWeekday || null,
    payload.title,
    payload.description || null,
    payload.exerciseName || null,
    payload.exerciseId || null,
    payload.plannedWeightKg || null,
    payload.plannedSets || null,
    payload.plannedReps || null,
  ];
  const { rows } = await pool.query(query, values);
  return rows[0];
}

async function getTodoById(todoId) {
  const { rows } = await pool.query(
    `
    SELECT
      t.id,
      t.client_id,
      t.is_completed,
      t.title,
      t.exercise_name,
      t.exercise_id,
      t.planned_weekday,
      to_char(t.planned_day, 'YYYY-MM-DD') AS planned_day,
      to_char(t.valid_from, 'YYYY-MM-DD') AS valid_from,
      to_char(t.valid_until, 'YYYY-MM-DD') AS valid_until,
      e.load_type AS exercise_load_type,
      e.muscle_group AS exercise_muscle_group
    FROM client_tasks t
    LEFT JOIN exercises e ON e.id = t.exercise_id
    WHERE t.id = $1
    `,
    [todoId]
  );
  return rows[0] || null;
}

async function getTrainingDaysByClientId(clientId) {
  const { rows } = await pool.query(
    `
      SELECT id, client_id, training_day, created_at
      , weekday_code
      FROM client_training_days
      WHERE client_id = $1
      ORDER BY weekday_code ASC, training_day ASC
    `,
    [clientId]
  );
  return rows;
}

async function createTrainingDay(clientId, trainingDay, weekdayCode) {
  try {
    const { rows } = await pool.query(
      `
        INSERT INTO client_training_days (client_id, training_day, weekday_code)
        VALUES ($1, $2, $3)
        RETURNING id, client_id, training_day, weekday_code, created_at
      `,
      [clientId, trainingDay, weekdayCode]
    );
    return rows[0] || null;
  } catch (error) {
    // Duplicate weekday selection for the same client should be idempotent.
    if (error.code === "23505") {
      return null;
    }
    throw error;
  }
}

async function getTrainingDayById(trainingDayId) {
  const { rows } = await pool.query(
    "SELECT id, client_id, training_day, weekday_code FROM client_training_days WHERE id = $1",
    [trainingDayId]
  );
  return rows[0] || null;
}

async function deleteTrainingDay(trainingDayId) {
  const { rows } = await pool.query(
    `
      DELETE FROM client_training_days
      WHERE id = $1
      RETURNING id, client_id, training_day, weekday_code, created_at
    `,
    [trainingDayId]
  );
  return rows[0] || null;
}

async function hasTrainingWeekday(clientId, weekdayCode) {
  const { rowCount } = await pool.query(
    `
      SELECT 1
      FROM client_training_days
      WHERE client_id = $1 AND weekday_code = $2
      LIMIT 1
    `,
    [clientId, weekdayCode]
  );
  return rowCount > 0;
}

async function updateTodoCompletion(todoId, payload) {
  const query = `
    UPDATE client_tasks
    SET
      actual_weight_kg = COALESCE($2, actual_weight_kg),
      actual_sets = COALESCE($3, actual_sets),
      actual_reps = COALESCE($4, actual_reps),
      is_completed = COALESCE($5, is_completed),
      completed_at = CASE
        WHEN COALESCE($5, is_completed) = TRUE THEN COALESCE($6::timestamptz, NOW())
        WHEN COALESCE($5, is_completed) = FALSE THEN NULL
        ELSE completed_at
      END
    WHERE id = $1
    RETURNING
      id, client_id, planned_day, planned_weekday, title, description, exercise_name,
      exercise_id,
      planned_weight_kg, planned_sets, planned_reps,
      actual_weight_kg, actual_sets, actual_reps,
      coach_comment,
      is_completed, completed_at, created_at
  `;
  const values = [
    todoId,
    payload.actualWeightKg || null,
    payload.actualSets || null,
    payload.actualReps || null,
    typeof payload.isCompleted === "boolean" ? payload.isCompleted : null,
    payload.completedAtIso || null,
  ];
  const { rows } = await pool.query(query, values);
  return rows[0] || null;
}

async function updateCoachComment(todoId, coachComment) {
  const { rows } = await pool.query(
    `
      UPDATE client_tasks
      SET coach_comment = $2
      WHERE id = $1
      RETURNING
        id, client_id, planned_day, planned_weekday, title, description, exercise_name,
        exercise_id,
        planned_weight_kg, planned_sets, planned_reps,
        actual_weight_kg, actual_sets, actual_reps,
        coach_comment, is_completed, completed_at, created_at
    `,
    [todoId, coachComment]
  );
  return rows[0] || null;
}

async function deleteTodoById(todoId) {
  const { rows } = await pool.query(
    `
      DELETE FROM client_tasks
      WHERE id = $1
      RETURNING id, client_id, title, exercise_name
    `,
    [todoId]
  );
  return rows[0] || null;
}

async function addCoachComment(todoId, coachId, commentText) {
  const { rows } = await pool.query(
    `
      INSERT INTO client_task_comments (task_id, coach_id, comment_text)
      VALUES ($1, $2, $3)
      RETURNING id, task_id, coach_id, comment_text, created_at
    `,
    [todoId, coachId, commentText]
  );
  return rows[0] || null;
}

module.exports = {
  getTodosByClientId,
  createTodo,
  getTodoById,
  deleteTodoById,
  updateTodoCompletion,
  getTrainingDaysByClientId,
  createTrainingDay,
  getTrainingDayById,
  deleteTrainingDay,
  hasTrainingWeekday,
  updateCoachComment,
  addCoachComment,
  getDefaultProgramIdForClient,
  closeOpenTasksForProgram,
};
