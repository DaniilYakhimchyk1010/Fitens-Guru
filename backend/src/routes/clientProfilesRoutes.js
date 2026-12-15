const express = require("express");
const clientProfilesController = require("../controllers/clientProfilesController");
const { authenticate, requireRole } = require("../middlewares/authMiddleware");
const { uploadClientPhoto } = require("../middlewares/uploadClientPhoto");
const { persistUploads } = require("../utils/fileStorage");

const router = express.Router();

router.get(
  "/me",
  authenticate,
  requireRole(["CLIENT"]),
  clientProfilesController.getMyProfile
);

router.patch(
  "/me",
  authenticate,
  requireRole(["CLIENT"]),
  uploadClientPhoto,
  persistUploads("clients"),
  clientProfilesController.patchMyProfile
);

module.exports = router;
