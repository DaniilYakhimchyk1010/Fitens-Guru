const express = require("express");
const moderation = require("../services/moderationService");
const workouts = require("../services/userWorkoutsService");
const { requireRole } = require("../middlewares/authMiddleware");

/** /api/admin/moderation — стоп-слова, настройки и журнал автоматической модерации, тренировки клиентов. */
const router = express.Router();
router.use(requireRole(["ADMIN"]));

const handle = (fn) => async (req, res, next) => {
  try {
    const result = await fn(req);
    if (result === undefined) res.status(204).send();
    else res.json(result);
  } catch (error) {
    next(error);
  }
};

router.get("/settings", handle(() => moderation.getSettings()));
router.put("/settings", handle((req) => moderation.updateSettings(req.body)));
router.get("/stop-words", handle(() => moderation.listStopWords()));
router.post("/stop-words", handle((req) => moderation.addStopWords(req.body)));
router.patch("/stop-words/:id", handle((req) => moderation.updateStopWord(req.params.id, req.body)));
router.delete("/stop-words/:id", handle((req) => moderation.deleteStopWord(req.params.id)));
// Примерить правила на текст, ничего не публикуя.
router.post(
  "/check",
  handle(async (req) => {
    const { verdict, hits } = await moderation.checkTexts({ "Текст": String(req.body?.text ?? "").slice(0, 5000) });
    return { verdict, hits };
  })
);
router.get("/events", handle(() => moderation.listEvents()));
router.get("/workouts", handle((req) => workouts.listForAdmin({ status: req.query.status })));
router.post("/workouts/:id/:action", handle((req) => workouts.decide(req.params.id, req.params.action, req.body)));

module.exports = router;
