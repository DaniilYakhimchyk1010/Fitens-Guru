const express = require("express");
const controller = require("../controllers/coachListingController");
const { requireRole } = require("../middlewares/authMiddleware");

/** /api/coach/listing — платное размещение тренера в каталоге (только сам тренер). */
const router = express.Router();
router.use(requireRole(["COACH"]));

router.get("/", controller.getMyListing);
router.post("/checkout", controller.startCheckout);

module.exports = router;
