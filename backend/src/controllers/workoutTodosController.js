const workoutTodosService = require("../services/workoutTodosService");

async function getWorkoutTodos(req, res) {
  const todos = await workoutTodosService.listTodos({
    requestedClientId: req.query.clientId,
    requestedClientEmail: req.query.clientEmail,
    actorUserId: req.user.id,
    actorRoles: req.user.roles,
  });
  res.json(todos);
}

async function postWorkoutTodo(req, res) {
  const todo = await workoutTodosService.createTodo(req.body, req.user);
  res.status(201).json(todo);
}

async function patchWorkoutTodoCompletion(req, res) {
  const updatedTodo = await workoutTodosService.completeTodo(
    req.params.id,
    req.body,
    req.user
  );
  res.json(updatedTodo);
}

async function getTrainingDays(req, res) {
  const days = await workoutTodosService.listTrainingDays({
    requestedClientId: req.query.clientId,
    requestedClientEmail: req.query.clientEmail,
    actorUserId: req.user.id,
    actorRoles: req.user.roles,
  });
  res.json(days);
}

async function postTrainingDay(req, res) {
  const day = await workoutTodosService.createTrainingDay(req.body, req.user);
  res.status(201).json(day);
}

async function deleteTrainingDay(req, res) {
  const deletedDay = await workoutTodosService.deleteTrainingDay(req.params.id, req.user);
  res.json(deletedDay);
}

async function deleteWorkoutTodo(req, res) {
  const deleted = await workoutTodosService.deleteTodo(req.params.id, req.user);
  res.json(deleted);
}

async function patchWorkoutTodoCoachComment(req, res) {
  const updatedTodo = await workoutTodosService.setCoachComment(
    req.params.id,
    req.body,
    req.user
  );
  res.json(updatedTodo);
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
