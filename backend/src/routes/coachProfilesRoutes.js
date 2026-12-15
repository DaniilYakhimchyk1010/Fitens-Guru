const express = require("express");
const coachProfilesController = require("../controllers/coachProfilesController");
const { authenticate, requireRole } = require("../middlewares/authMiddleware");
const { uploadCoachPhoto } = require("../middlewares/uploadCoachPhoto");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();

/** Публичный список тренеров для регистрации. */
router.get("/", coachProfilesController.listCoachProfiles);

router.patch(
  "/:userId",
  authenticate,
  requireRole(["ADMIN", "COACH"]),
  uploadCoachPhoto,
  persistUploads("coaches"),
  coachProfilesController.patchCoachProfile
);

module.exports = router;
