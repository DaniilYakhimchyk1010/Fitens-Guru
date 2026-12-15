const express = require("express");
const exercisesController = require("../controllers/exercisesController");
const { uploadExerciseMedia } = require("../middlewares/uploadExerciseMedia");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();

router.get("/", exercisesController.getExercises);
router.post("/", uploadExerciseMedia, persistUploads("exercises"), exercisesController.postExercise);
router.patch("/:id", uploadExerciseMedia, persistUploads("exercises"), exercisesController.patchExercise);
router.delete("/:id", exercisesController.deleteExercise);

module.exports = router;
