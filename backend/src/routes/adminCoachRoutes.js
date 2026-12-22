const express = require("express");
const adminCoachController = require("../controllers/adminCoachController");
const coachProfilesController = require("../controllers/coachProfilesController");
const { requireRole } = require("../middlewares/authMiddleware");
const { uploadCoachPhoto } = require("../middlewares/uploads");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();
router.use(requireRole(["ADMIN"]));

router.get("/", coachProfilesController.listCoaches);
router.get("/:coachId", adminCoachController.getCoachOverview);
router.patch("/:coachId", uploadCoachPhoto, persistUploads("coaches"), coachProfilesController.patchCoachProfile);
router.get("/:coachId/chats/:clientId", adminCoachController.getCoachChat);

module.exports = router;
