const pool = require("../db/pool");
const { prisma, toDbDate, toId, toPgRow } = require("../db/prisma");

const mapTask = (row) => toPgRow(row, ["planned_day", "valid_from", "valid_until"]);
const mapTrainingDay = (row) => toPgRow(row, ["training_day"]);
const intOrNull = (value) => (value ? Number(value) : null);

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
  const program = await prisma.client_programs.findFirst({
    where: { client_id: toId(clientId) },
    orderBy: { id: "desc" },
    select: { id: true },
  });
  return program ? Number(program.id) : null;
}

/** Закрыть «текущую волну» задач программы: на календарных датах после valid_until старая сетка не показывается. */
async function closeOpenTasksForProgram(programId) {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  await prisma.client_tasks.updateMany({
    where: { program_id: toId(programId), valid_until: null },
    data: { valid_until: toDbDate(yesterday) },
  });
}

async function createTodo(payload) {
  const row = await prisma.client_tasks.create({
    data: {
      client_id: toId(payload.clientId),
      program_id: payload.programId ? toId(payload.programId) : null,
      valid_from: toDbDate(payload.validFrom || new Date()),
      valid_until: toDbDate(payload.validUntil || null),
      planned_day: toDbDate(payload.plannedDay || null),
      planned_weekday: intOrNull(payload.plannedWeekday),
      title: payload.title,
      description: payload.description || null,
      exercise_name: payload.exerciseName || null,
      exercise_id: payload.exerciseId ? toId(payload.exerciseId) : null,
      planned_weight_kg: payload.plannedWeightKg || null,
      planned_sets: intOrNull(payload.plannedSets),
      planned_reps: intOrNull(payload.plannedReps),
    },
    omit: { user_workout_id: true },
  });
  return mapTask(row);
}

async function getTodoById(todoId) {
  const row = await prisma.client_tasks.findUnique({
    where: { id: toId(todoId) },
    select: {
      id: true,
      client_id: true,
      is_completed: true,
      title: true,
      exercise_name: true,
      exercise_id: true,
      planned_weekday: true,
      planned_day: true,
      valid_from: true,
      valid_until: true,
      exercise: { select: { load_type: true, muscle_group: true } },
    },
  });
  if (!row) return null;
  const { exercise, ...task } = row;
  return mapTask({
    ...task,
    exercise_load_type: exercise?.load_type ?? null,
    exercise_muscle_group: exercise?.muscle_group ?? null,
  });
}

async function getTrainingDaysByClientId(clientId) {
  const rows = await prisma.client_training_days.findMany({
    where: { client_id: toId(clientId) },
    orderBy: [{ weekday_code: "asc" }, { training_day: "asc" }],
  });
  return rows.map(mapTrainingDay);
}

/** День, который уже выбран, → null. */
async function createTrainingDay(clientId, trainingDay, weekdayCode) {
  try {
    const row = await prisma.client_training_days.create({
      data: { client_id: toId(clientId), training_day: toDbDate(trainingDay), weekday_code: weekdayCode },
    });
    return mapTrainingDay(row);
  } catch (error) {
    if (error.code === "P2002") return null;
    throw error;
  }
}

async function getTrainingDayById(trainingDayId) {
  return mapTrainingDay(await prisma.client_training_days.findUnique({ where: { id: toId(trainingDayId) } }));
}

async function deleteTrainingDay(trainingDayId) {
  const where = { id: toId(trainingDayId) };
  const row = await prisma.client_training_days.findUnique({ where });
  if (!row) return null;
  const { count } = await prisma.client_training_days.deleteMany({ where });
  return count > 0 ? mapTrainingDay(row) : null;
}

async function hasTrainingWeekday(clientId, weekdayCode) {
  const row = await prisma.client_training_days.findFirst({
    where: { client_id: toId(clientId), weekday_code: weekdayCode },
    select: { id: true },
  });
  return Boolean(row);
}

async function updateAndReturn(todoId, data) {
  const where = { id: toId(todoId) };
  const omit = { user_workout_id: true, program_id: true, valid_from: true, valid_until: true };
  // Пустой UPDATE Prisma не выполняет: менять нечего — возвращаем как есть.
  const isEmpty = Object.values(data).every((value) => value === undefined);
  const row = isEmpty
    ? await prisma.client_tasks.findUnique({ where, omit })
    : (await prisma.client_tasks.updateManyAndReturn({ where, data, omit }))[0];
  return mapTask(row);
}

/** Пустые вес, подходы и повторы не затирают прежние. */
async function updateTodoCompletion(todoId, { actualWeightKg, actualSets, actualReps, isCompleted, completedAtIso }) {
  const data = {
    actual_weight_kg: actualWeightKg || undefined,
    actual_sets: actualSets || undefined,
    actual_reps: actualReps || undefined,
  };
  if (typeof isCompleted === "boolean") {
    data.is_completed = isCompleted;
    data.completed_at = isCompleted ? new Date(completedAtIso || Date.now()) : null;
  }
  return updateAndReturn(todoId, data);
}

async function updateCoachComment(todoId, coachComment) {
  return updateAndReturn(todoId, { coach_comment: coachComment });
}

async function deleteTodoById(todoId) {
  const where = { id: toId(todoId) };
  const row = await prisma.client_tasks.findUnique({
    where,
    select: { id: true, client_id: true, title: true, exercise_name: true },
  });
  if (!row) return null;
  const { count } = await prisma.client_tasks.deleteMany({ where });
  return count > 0 ? toPgRow(row) : null;
}

async function addCoachComment(todoId, coachId, commentText) {
  const row = await prisma.client_task_comments.create({
    data: { task_id: toId(todoId), coach_id: toId(coachId), comment_text: commentText },
  });
  return toPgRow(row);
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
