const express = require("express");
const controller = require("../controllers/coachListingController");

/**
 * /api/checkout/mock — учебная касса. Доступ только к своим счетам (проверка в сервисе);
 * если учебная касса выключена (MOCK_PAYMENTS=0 / production), любой счёт отвечает 404.
 */
const router = express.Router();

router.get("/:token", controller.getMockCheckout);
// outcome: success | decline | cancel (проверяется в сервисе)
router.post("/:token/complete", controller.completeMockCheckout);

module.exports = router;
