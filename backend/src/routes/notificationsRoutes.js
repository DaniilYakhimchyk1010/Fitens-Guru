const express = require("express");
const notificationsController = require("../controllers/notificationsController");

const router = express.Router();

router.get("/", notificationsController.getNotifications);
router.patch("/read-all", notificationsController.patchNotificationsReadAll);

module.exports = router;
