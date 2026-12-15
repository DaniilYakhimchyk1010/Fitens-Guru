const express = require("express");
const googleCalendarController = require("../controllers/googleCalendarController");
const { authenticate, requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

router.get("/callback", googleCalendarController.callback);

router.get("/status", authenticate, requireRole(["COACH"]), googleCalendarController.status);
router.get("/connect", authenticate, requireRole(["COACH"]), googleCalendarController.connect);
router.post("/disconnect", authenticate, requireRole(["COACH"]), googleCalendarController.disconnect);
router.get("/events", authenticate, requireRole(["COACH"]), googleCalendarController.listEvents);
router.post("/events", authenticate, requireRole(["COACH"]), googleCalendarController.createEvent);
router.delete("/events/:id", authenticate, requireRole(["COACH"]), googleCalendarController.removeEvent);

module.exports = router;
