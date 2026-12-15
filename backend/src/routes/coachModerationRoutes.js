const express = require("express");
const controller = require("../controllers/coachCardController");
const { requireRole } = require("../middlewares/authMiddleware");

/** /api/admin/coach-moderation — модерация карточек тренеров (только администратор). */
const router = express.Router();
router.use(requireRole(["ADMIN"]));

router.get("/", controller.listModerationQueue);
router.get("/:coachId", controller.getCardForModeration);
router.post("/certificates/:certificateId/verify", controller.setCertificateVerified);
// action: approve | reject | block | unblock (проверяется в сервисе)
router.post("/:coachId/:action", controller.moderate);

module.exports = router;
