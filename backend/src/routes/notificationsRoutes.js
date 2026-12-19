const express = require("express");
const notificationsController = require("../controllers/notificationsController");

const router = express.Router();

router.get("/", notificationsController.getNotifications);
router.patch("/read-all", notificationsController.patchNotificationsReadAll);
router.get("/push", notificationsController.getPushKey);
router.post("/push", notificationsController.postPushSubscription);
router.delete("/push", notificationsController.deletePushSubscription);

module.exports = router;
