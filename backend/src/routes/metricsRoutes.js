const express = require("express");
const metricsController = require("../controllers/metricsController");

const router = express.Router();

router.get("/", metricsController.getClientMetrics);
// Силовой прогресс по истории выполнения упражнений.
router.get("/strength", metricsController.getStrengthProgress);
router.post("/", metricsController.postClientMetric);

module.exports = router;
