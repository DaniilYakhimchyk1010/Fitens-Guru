const express = require("express");
const coachProfilesController = require("../controllers/coachProfilesController");
const { requireRole } = require("../middlewares/authMiddleware");
const { uploadCoachPhoto } = require("../middlewares/uploads");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();
router.use(requireRole(["COACH"]));

/** Свой профиль тренера: имя, фото, возраст, достижения. */
router.get("/", coachProfilesController.getMyCoachProfile);
router.patch("/", uploadCoachPhoto, persistUploads("coaches"), coachProfilesController.patchMyCoachProfile);

module.exports = router;
