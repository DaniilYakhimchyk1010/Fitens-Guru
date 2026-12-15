const express = require("express");
const adminClientController = require("../controllers/adminClientController");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get(
  "/:clientId",
  requireRole(["ADMIN"]),
  adminClientController.getClientOverview
);

router.get(
  "/:clientId/chat",
  requireRole(["ADMIN"]),
  adminClientController.getClientChat
);

module.exports = router;
