const express = require("express");
const controller = require("../controllers/coachCardController");
const { requireRole } = require("../middlewares/authMiddleware");
const { uploadCoachPhoto } = require("../middlewares/uploadCoachPhoto");
const { uploadCoachCertificate } = require("../middlewares/uploadCoachCertificate");
const { persistUploads } = require("../utils/fileStorage");

/** /api/coach/card — карточка тренера (только сам тренер). */
const router = express.Router();
router.use(requireRole(["COACH"]));

router.get("/", controller.getMyCard);
router.patch("/", uploadCoachPhoto, persistUploads("coaches"), controller.updateMyCard);
router.put("/specializations", controller.setMySpecializations);
router.post("/certificates", uploadCoachCertificate, persistUploads("certificates"), controller.addMyCertificate);
router.delete("/certificates/:certificateId", controller.deleteMyCertificate);
router.post("/submit", controller.submitMyCard);
// Набор клиентов: лимит меняется в любом статусе карточки, без модерации.
router.get("/capacity", controller.getMyCapacity);
router.put("/capacity", controller.setMyCapacity);

module.exports = router;
