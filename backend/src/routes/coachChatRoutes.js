const express = require("express");
const coachChatController = require("../controllers/coachChatController");
const { requireRole } = require("../middlewares/authMiddleware");
const { uploadChatMedia } = require("../middlewares/uploadChatMedia");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();

// Файл из переписки: её участники и администратор.
router.get("/media/:id", requireRole(["CLIENT", "COACH", "ADMIN"]), coachChatController.getMedia);

router.use(requireRole(["CLIENT", "COACH"]));
router.get("/dialogs", coachChatController.getDialogs);
router.get("/unread", coachChatController.getUnread);
router.get("/", coachChatController.getMessages);
router.post("/", coachChatController.postMessage);
// Собеседник — в query: право писать проверяется до приёма файла.
router.post("/media", coachChatController.checkCanWrite, uploadChatMedia, persistUploads("chat"), coachChatController.postMedia);
router.post("/read", coachChatController.postRead);

module.exports = router;
