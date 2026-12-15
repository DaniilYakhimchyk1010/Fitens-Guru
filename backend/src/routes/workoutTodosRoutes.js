const express = require("express");
const workoutTodosController = require("../controllers/workoutTodosController");

const router = express.Router();

router.get("/", workoutTodosController.getWorkoutTodos);
router.post("/", workoutTodosController.postWorkoutTodo);
router.patch("/:id/complete", workoutTodosController.patchWorkoutTodoCompletion);
router.patch("/:id/coach-comment", workoutTodosController.patchWorkoutTodoCoachComment);
router.delete("/:id", workoutTodosController.deleteWorkoutTodo);
router.get("/training-days", workoutTodosController.getTrainingDays);
router.post("/training-days", workoutTodosController.postTrainingDay);
router.delete("/training-days/:id", workoutTodosController.deleteTrainingDay);

module.exports = router;
