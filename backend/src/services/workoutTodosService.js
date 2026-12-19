const workoutTodosRepository = require("../repositories/workoutTodosRepository");
const exercisesRepository = require("../repositories/exercisesRepository");
const notificationsService = require("./notificationsService");
const { assertManagesClient, resolveClientIdForRead } = require("./clientReadScope");
const { assertClientFeature } = require("./clientAccess");
const httpError = require("../utils/httpError");

function exerciseAllowsExternalWeight(exercise) {
  if (!exercise) return true;
  const loadType = String(exercise.load_type || "").toLowerCase();
  if (loadType === "bodyweight" || loadType === "cardio") return false;
  if (String(exercise.muscle_group || "").toLowerCase() === "cardio") return false;
  return true;
}
const {
  isYmdWithinClientCompletionCap,
  parseYmdToLocalDate,
  resolveRecurringTodoValidFrom,
  sessionYmdToUtcNoonIso,
  todoAllowsClientCompletionSession,
} = require("../utils/todoSessionDate");
const { optionalNonNegativeInt } = require("../utils/nonNegativeInt");
const workoutLogsRepository = require("../repositories/workoutLogsRepository");

function todoDisplayTitle(row) {
  if (!row) return "";
  const t = row.title != null && String(row.title).trim() ? String(row.title).trim() : "";
  if (t) return t;
  const en = row.exercise_name != null && String(row.exercise_name).trim()
    ? String(row.exercise_name).trim()
    : "";
  return en || "";
}

async function listTodos(params) {
  const clientId = await resolveClientIdForRead(params);
  return workoutTodosRepository.getTodosByClientId(Number(clientId));
}

async function createTodo(data, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  const clientId = data.clientId != null ? Number(data.clientId) : null;

  // Клиент добавляет в план свои тренировки целиком (userWorkoutsService.setSchedule).
  if (isCoach || isAdmin) {
    if (!clientId) {
      throw httpError(400, "clientId, title and plannedWeekday are required");
    }
    await assertManagesClient(actor, clientId);
    if (!isAdmin) await assertClientFeature(clientId, "training");
  } else {
    throw httpError(403, "Добавлять упражнения в план может тренер клиента или администратор");
  }

  if (!clientId || !data.title || !data.plannedWeekday) {
    throw httpError(400, "clientId, title and plannedWeekday are required");
  }

  const hasSelectedDay = await workoutTodosRepository.hasTrainingWeekday(
    clientId,
    Number(data.plannedWeekday)
  );
  if (!hasSelectedDay) {
    throw httpError(400, "Client has not selected this training day");
  }

  let plannedWeightKg = data.plannedWeightKg;
  const exerciseId = data.exerciseId ? Number(data.exerciseId) : null;
  let linkedExercise = null;
  if (exerciseId) {
    linkedExercise = await exercisesRepository.getExerciseById(exerciseId);
    if (!linkedExercise) {
      throw httpError(400, "Упражнение не найдено в библиотеке");
    }
    if (!exerciseAllowsExternalWeight(linkedExercise)) {
      plannedWeightKg = null;
    }
  }

  if (plannedWeightKg != null && String(plannedWeightKg).trim() !== "") {
    const w = Number(plannedWeightKg);
    // DB: planned_weight_kg NUMERIC(6,2) → max 9999.99
    if (!Number.isFinite(w) || w < 0) {
      throw httpError(400, "Плановый вес не может быть отрицательным");
    }
    if (w > 9999.99) {
      throw httpError(400, "Плановый вес не может быть больше 9999.99 кг");
    }
    if (linkedExercise && !exerciseAllowsExternalWeight(linkedExercise)) {
      throw httpError(400, "Для этого упражнения вес не задаётся (вес тела / кардио)");
    }
  } else {
    plannedWeightKg = null;
  }

  const programId = await workoutTodosRepository.getDefaultProgramIdForClient(clientId);

  const validFrom = resolveRecurringTodoValidFrom(data.validFrom, Number(data.plannedWeekday));

  const created = await workoutTodosRepository.createTodo({
    clientId,
    programId,
    validFrom,
    validUntil: data.validUntil || null,
    plannedDay: null,
    plannedWeekday: Number(data.plannedWeekday),
    title: data.title,
    description: data.description,
    exerciseName: data.exerciseName,
    exerciseId,
    plannedWeightKg,
    plannedSets: data.plannedSets,
    plannedReps: data.plannedReps,
  });
  if (isCoach || isAdmin) {
    await notificationsService.notifyWorkoutTodoAdded(clientId, todoDisplayTitle(created));
  }
  return created;
}

async function listTrainingDays(params) {
  const clientId = await resolveClientIdForRead(params);
  return workoutTodosRepository.getTrainingDaysByClientId(Number(clientId));
}

async function createTrainingDay(data, actor) {
  if (!actor.roles.includes("CLIENT")) {
    throw httpError(403, "Only client can select training day");
  }
  if (!data.weekdayCode) {
    throw httpError(400, "weekdayCode is required");
  }
  const weekdayCode = Number(data.weekdayCode);
  if (!Number.isInteger(weekdayCode) || weekdayCode < 1 || weekdayCode > 7) {
    throw httpError(400, "weekdayCode must be integer from 1 to 7");
  }

  const created = await workoutTodosRepository.createTrainingDay(actor.id, null, weekdayCode);
  if (created) {
    await notificationsService.notifyCoachesClientAddedTrainingDay(
      Number(actor.id),
      weekdayCode
    );
    return created;
  }

  const existingDays = await workoutTodosRepository.getTrainingDaysByClientId(actor.id);
  return existingDays.find((day) => Number(day.weekday_code) === weekdayCode);
}

async function deleteTrainingDay(trainingDayId, actor) {
  if (!actor.roles.includes("CLIENT")) {
    throw httpError(403, "Only client can remove training day");
  }

  const day = await workoutTodosRepository.getTrainingDayById(Number(trainingDayId));
  if (!day) {
    throw httpError(404, "Training day not found");
  }
  if (Number(day.client_id) !== Number(actor.id)) {
    throw httpError(403, "You can remove only your own training days");
  }

  const deleted = await workoutTodosRepository.deleteTrainingDay(Number(trainingDayId));
  if (deleted) {
    await notificationsService.notifyCoachesClientRemovedTrainingDay(
      Number(deleted.client_id),
      Number(day.weekday_code)
    );
  }
  return deleted;
}

async function completeTodo(todoId, data, actor) {
  if (!actor.roles.includes("CLIENT")) {
    throw httpError(403, "Only client can mark workout completion");
  }

  const todo = await workoutTodosRepository.getTodoById(Number(todoId));
  if (!todo) {
    throw httpError(404, "Todo not found");
  }

  if (Number(todo.client_id) !== Number(actor.id)) {
    throw httpError(403, "You can update only your own todos");
  }

  let completedAtIso = null;
  if (data.isCompleted === true) {
    const raw =
      data.sessionDate != null && String(data.sessionDate).trim() !== ""
        ? String(data.sessionDate).trim().slice(0, 10)
        : data.session_date != null && String(data.session_date).trim() !== ""
          ? String(data.session_date).trim().slice(0, 10)
          : "";
    if (!raw || !parseYmdToLocalDate(raw)) {
      throw httpError(400, "Укажите корректную дату тренировки (YYYY-MM-DD)");
    }
    if (!isYmdWithinClientCompletionCap(raw)) {
      throw httpError(400, "Нельзя отметить выполнение за будущую дату");
    }
    if (!todoAllowsClientCompletionSession(todo, raw)) {
      throw httpError(400, "Упражнение не относится к выбранной дате или дата вне периода программы");
    }
    completedAtIso = sessionYmdToUtcNoonIso(raw);
  }

  let actualWeightKg = optionalNonNegativeInt(data.actualWeightKg, "Вес");
  const actualSets = optionalNonNegativeInt(data.actualSets, "Подходы", 100);
  const actualReps = optionalNonNegativeInt(data.actualReps, "Повторы", 1000);
  if (todo.exercise_id) {
    const linkedExercise = await exercisesRepository.getExerciseById(Number(todo.exercise_id));
    if (linkedExercise && !exerciseAllowsExternalWeight(linkedExercise)) {
      actualWeightKg = null;
    }
  } else if (
    String(todo.exercise_load_type || "").toLowerCase() === "bodyweight" ||
    String(todo.exercise_load_type || "").toLowerCase() === "cardio" ||
    String(todo.exercise_muscle_group || "").toLowerCase() === "cardio"
  ) {
    actualWeightKg = null;
  }

  let linkedName = null;
  if (todo.exercise_id) {
    const linked = await exercisesRepository.getExerciseById(Number(todo.exercise_id));
    linkedName = linked?.name || null;
  }

  const updated = await workoutTodosRepository.updateTodoCompletion(Number(todoId), {
    actualWeightKg,
    actualSets,
    actualReps,
    isCompleted: data.isCompleted,
    completedAtIso,
  });

  // История для силового прогресса: повторяющееся задание хранит в себе только последний факт.
  const sessionYmd = completedAtIso ? completedAtIso.slice(0, 10) : null;
  if (data.isCompleted === true && sessionYmd) {
    await workoutLogsRepository.upsertLog({
      clientId: Number(todo.client_id),
      taskId: Number(todoId),
      exerciseId: todo.exercise_id ? Number(todo.exercise_id) : null,
      exerciseName: linkedName || todo.exercise_name || todo.title,
      performedOn: sessionYmd,
      weightKg: actualWeightKg,
      sets: actualSets,
      reps: actualReps,
    });
  } else if (data.isCompleted === false) {
    const raw = String(data.sessionDate || data.session_date || "").trim().slice(0, 10);
    await workoutLogsRepository.deleteLog(Number(todoId), /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null);
  }

  return updated;
}

async function deleteTodo(todoId, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    throw httpError(403, "Удалять упражнения могут только тренер или администратор");
  }

  const todo = await workoutTodosRepository.getTodoById(Number(todoId));
  if (!todo) {
    throw httpError(404, "Задача не найдена");
  }

  await assertManagesClient(actor, Number(todo.client_id));

  const deleted = await workoutTodosRepository.deleteTodoById(Number(todoId));
  if (!deleted) {
    throw httpError(404, "Задача не найдена");
  }

  return deleted;
}

async function setCoachComment(todoId, data, actor) {
  const isCoach = actor.roles.includes("COACH");
  const isAdmin = actor.roles.includes("ADMIN");
  if (!isCoach && !isAdmin) {
    throw httpError(403, "Only coach can add comment");
  }

  const todo = await workoutTodosRepository.getTodoById(Number(todoId));
  if (!todo) {
    throw httpError(404, "Todo not found");
  }

  await assertManagesClient(actor, Number(todo.client_id));

  const commentText = data.coachComment ? String(data.coachComment).trim() : "";
  if (!commentText) {
    throw httpError(400, "coachComment is required");
  }

  await workoutTodosRepository.addCoachComment(Number(todoId), Number(actor.id), commentText);
  // Keep legacy field for quick preview/backward compatibility.
  const updated = await workoutTodosRepository.updateCoachComment(Number(todoId), commentText);
  await notificationsService.notifyWorkoutTodoCoachComment(
    Number(todo.client_id),
    todoDisplayTitle(todo)
  );
  return updated;
}

module.exports = {
  listTodos,
  createTodo,
  deleteTodo,
  completeTodo,
  listTrainingDays,
  createTrainingDay,
  deleteTrainingDay,
  setCoachComment,
};
