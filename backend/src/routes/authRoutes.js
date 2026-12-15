const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/authMiddleware");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", authController.login);
router.get("/me", authenticate, authController.me);
router.patch("/me", authenticate, authController.patchMe);
router.post("/logout", authenticate, authController.logout);
router.get("/oauth/google/status", authController.googleOAuthStatus);
router.get("/oauth/google", authController.googleOAuthStart);
router.get("/oauth/google/callback", authController.googleOAuthCallback);
router.get("/telegram/status", authController.telegramAuthStatus);
router.post("/telegram", authController.telegramLogin);

module.exports = router;
