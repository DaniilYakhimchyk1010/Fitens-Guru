const express = require("express");
const service = require("../services/userWorkoutsService");
const { requireRole } = require("../middlewares/authMiddleware");

/** /api/user-workouts — тренировки, которые клиенты собирают сами, и обмен ими. */
const router = express.Router();
router.use(requireRole(["CLIENT"]));

const handle = (fn, status = 200) => async (req, res, next) => {
  try {
    const result = await fn(req);
    if (result === undefined) res.status(204).send();
    else res.status(status).json(result);
  } catch (error) {
    next(error);
  }
};

router.get("/", handle((req) => service.listMine(req.user)));
router.get("/public", handle((req) => service.listPublic(req.user, req.query)));
router.get("/:id", handle((req) => service.getOne(req.user, req.params.id)));
router.post("/", handle((req) => service.create(req.user, req.body), 201));
router.put("/:id", handle((req) => service.update(req.user, req.params.id, req.body)));
router.delete("/:id", handle((req) => service.remove(req.user, req.params.id)));
router.post("/:id/publish", handle((req) => service.setPublished(req.user, req.params.id, true)));
router.post("/:id/unpublish", handle((req) => service.setPublished(req.user, req.params.id, false)));
router.post("/:id/copy", handle((req) => service.copy(req.user, req.params.id), 201));
// { weekdays: [1, 3] } — дни недели в плане; пустой список убирает тренировку из плана.
router.put("/:id/schedule", handle((req) => service.setSchedule(req.user, req.params.id, req.body)));

module.exports = router;
