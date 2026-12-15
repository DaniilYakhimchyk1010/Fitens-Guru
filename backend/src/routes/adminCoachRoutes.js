const express = require("express");
const adminCoachController = require("../controllers/adminCoachController");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get(
  "/:coachId",
  requireRole(["ADMIN"]),
  adminCoachController.getCoachOverview
);

router.get(
  "/:coachId/chats/:clientId",
  requireRole(["ADMIN"]),
  adminCoachController.getCoachChat
);

module.exports = router;
