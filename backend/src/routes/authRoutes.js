const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/authMiddleware");

const { loginLimits, currentPasswordLimit } = require("../middlewares/rateLimits");

const router = express.Router();

router.post("/register", authController.register);
router.post("/login", loginLimits, authController.login);
router.get("/me", authenticate, authController.me);
router.patch("/me", authenticate, currentPasswordLimit, authController.patchMe);
router.post("/logout", authenticate, authController.logout);
router.get("/oauth/google/status", authController.googleOAuthStatus);
router.get("/oauth/google", authController.googleOAuthStart);
router.get("/oauth/google/callback", authController.googleOAuthCallback);

module.exports = router;
