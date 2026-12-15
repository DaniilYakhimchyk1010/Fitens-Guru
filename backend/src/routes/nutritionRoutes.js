const express = require("express");
const nutrition = require("../services/nutritionService");
const { requireRole } = require("../middlewares/authMiddleware");

const router = express.Router();

/** fn(req) → тело ответа; undefined → 204. */
const handle = (fn, status = 200) => async (req, res, next) => {
  try {
    const data = await fn(req);
    if (data === undefined) res.status(204).end();
    else res.status(status).json(data);
  } catch (error) {
    next(error);
  }
};
const client = requireRole(["CLIENT"]);
const coach = requireRole(["COACH"]);
const both = requireRole(["CLIENT", "COACH"]);

// Продукты
router.get("/foods", both, handle((req) => nutrition.searchFoods(req.user, req.query)));
router.post("/foods", both, handle((req) => nutrition.createFood(req.user, req.body), 201));
router.delete("/foods/:id", both, handle((req) => nutrition.deleteFood(req.user, req.params.id)));

// Тренер: план и дневник клиента
router.get("/clients/:clientId/plan", coach, handle((req) => nutrition.getPlanForCoach(req.user, req.params.clientId)));
router.put("/clients/:clientId/plan", coach, handle((req) => nutrition.savePlan(req.user, req.params.clientId, req.body)));
router.get("/clients/:clientId/diary", coach, handle((req) => nutrition.getDiaryForCoach(req.user, req.params.clientId, req.query)));

// Клиент: день дневника
router.get("/", client, handle((req) => nutrition.getOverview(req.user, req.query)));
router.put("/eaten", client, handle((req) => nutrition.setEaten(req.user, req.body)));
router.post("/entries", client, handle((req) => nutrition.addEntry(req.user, req.body), 201));
router.put("/entries/:id", client, handle((req) => nutrition.updateEntry(req.user, req.params.id, req.body)));
router.delete("/entries/:id", client, handle((req) => nutrition.removeEntry(req.user, req.params.id)));

module.exports = router;
