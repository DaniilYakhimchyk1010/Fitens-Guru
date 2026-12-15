const workoutTodosService = require("../services/workoutTodosService");

async function getWorkoutTodos(req, res, next) {
  try {
    const todos = await workoutTodosService.listTodos({
      requestedClientId: req.query.clientId,
      requestedClientEmail: req.query.clientEmail,
      actorUserId: req.user.id,
      actorRoles: req.user.roles,
    });
    res.json(todos);
  } catch (error) {
    next(error);
  }
}

async function postWorkoutTodo(req, res, next) {
  try {
    const todo = await workoutTodosService.createTodo(req.body, req.user);
    res.status(201).json(todo);
  } catch (error) {
    next(error);
  }
}

async function patchWorkoutTodoCompletion(req, res, next) {
  try {
    const updatedTodo = await workoutTodosService.completeTodo(
      req.params.id,
      req.body,
      req.user
    );
    res.json(updatedTodo);
  } catch (error) {
    next(error);
  }
}

async function getTrainingDays(req, res, next) {
  try {
    const days = await workoutTodosService.listTrainingDays({
      requestedClientId: req.query.clientId,
      requestedClientEmail: req.query.clientEmail,
      actorUserId: req.user.id,
      actorRoles: req.user.roles,
    });
    res.json(days);
  } catch (error) {
    next(error);
  }
}

async function postTrainingDay(req, res, next) {
  try {
    const day = await workoutTodosService.createTrainingDay(req.body, req.user);
    res.status(201).json(day);
  } catch (error) {
    next(error);
  }
}

async function deleteTrainingDay(req, res, next) {
  try {
    const deletedDay = await workoutTodosService.deleteTrainingDay(req.params.id, req.user);
    res.json(deletedDay);
  } catch (error) {
    next(error);
  }
}

async function deleteWorkoutTodo(req, res, next) {
  try {
    const deleted = await workoutTodosService.deleteTodo(req.params.id, req.user);
    res.json(deleted);
  } catch (error) {
    next(error);
  }
}

async function patchWorkoutTodoCoachComment(req, res, next) {
  try {
    const updatedTodo = await workoutTodosService.setCoachComment(
      req.params.id,
      req.body,
      req.user
    );
    res.json(updatedTodo);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getWorkoutTodos,
  postWorkoutTodo,
  patchWorkoutTodoCompletion,
  deleteWorkoutTodo,
  getTrainingDays,
  postTrainingDay,
  deleteTrainingDay,
  patchWorkoutTodoCoachComment,
};
