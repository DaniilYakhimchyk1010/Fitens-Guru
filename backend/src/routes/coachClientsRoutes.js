const express = require("express");
const coachClientsController = require("../controllers/coachClientsController");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/", requireRole(["ADMIN"]), coachClientsController.postCoachClient);
router.get("/my-clients", requireRole(["COACH"]), coachClientsController.getMyClients);

module.exports = router;
