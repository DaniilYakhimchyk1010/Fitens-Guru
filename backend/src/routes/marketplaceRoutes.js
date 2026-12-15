const express = require("express");
const c = require("../controllers/marketplaceController");
const { authenticate, requireRole } = require("../middlewares/authMiddleware");

/** /api/catalog — каталог тренеров (открыт без входа). */
const catalog = express.Router();
catalog.get("/filters", c.getCatalogFilters);
catalog.get("/coaches", c.searchCatalog);
catalog.get("/coaches/:coachId", c.getCatalogCoach);
catalog.get("/coaches/:coachId/reviews", c.getCatalogReviews);

/** /api/engagements — сотрудничество клиента с тренером. Завершить может и тренер. */
const engagements = express.Router();
engagements.use(authenticate);
engagements.get("/", requireRole(["CLIENT"]), c.listMyEngagements);
// Что открыто клиенту (чат, питание) по текущему тренеру.
engagements.get("/access", requireRole(["CLIENT"]), c.getMyAccess);
engagements.post("/", requireRole(["CLIENT"]), c.requestEngagement);
engagements.post("/:id/cancel", requireRole(["CLIENT"]), c.cancelEngagement);
engagements.post("/:id/pay", requireRole(["CLIENT"]), c.payEngagement);
engagements.put("/:id/review", requireRole(["CLIENT"]), c.upsertReview);
engagements.post("/:id/end", requireRole(["CLIENT", "COACH"]), c.endEngagement);

/** /api/coach/offers, /api/coach/engagements, /api/coach/reviews — кабинет тренера. */
const coach = express.Router();
coach.use(authenticate, requireRole(["COACH"]));
coach.get("/offers", c.listMyOffers);
coach.post("/offers", c.createOffer);
coach.put("/offers/:id", c.updateOffer);
coach.post("/offers/:id/active", c.setOfferActive);
coach.get("/engagements", c.listCoachEngagements);
coach.post("/engagements/:id/accept", c.acceptEngagement);
coach.post("/engagements/:id/reject", c.rejectEngagement);
coach.get("/reviews", c.listMyReviewsAsCoach);
coach.put("/reviews/:id/reply", c.replyToReview);

/** /api/admin/reviews — администратор скрывает недопустимые отзывы. */
const admin = express.Router();
admin.use(authenticate, requireRole(["ADMIN"]));
admin.get("/", c.listReviewsForAdmin);
admin.post("/:id/hidden", c.setReviewHidden);

module.exports = { catalog, engagements, coach, admin };
