const express = require("express");
const coachNotesController = require("../controllers/coachNotesController");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get("/", requireRole(["COACH"]), coachNotesController.list);
router.post("/", requireRole(["COACH"]), coachNotesController.create);
router.patch("/:id", requireRole(["COACH"]), coachNotesController.update);
router.delete("/:id", requireRole(["COACH"]), coachNotesController.remove);

module.exports = router;
