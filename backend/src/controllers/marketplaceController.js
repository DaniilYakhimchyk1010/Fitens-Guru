const catalogService = require("../services/catalogService");
const coachOffersService = require("../services/coachOffersService");
const engagementsService = require("../services/engagementsService");
const reviewsService = require("../services/reviewsService");

function handle(fn) {
  return async (req, res, next) => {
    try {
      res.json(await fn(req));
    } catch (error) {
      next(error);
    }
  };
}

/** Каталог открыт и без входа; если сессия есть — знаем, кто смотрит (для кнопок на странице тренера). */
function viewer(req) {
  if (!req.session?.userId) return {};
  return { id: req.session.userId, roles: req.session.roles || [] };
}

module.exports = {
  // --- каталог (клиент / гость)
  searchCatalog: handle((req) => catalogService.search(req.query)),
  getCatalogFilters: handle(() => catalogService.getFilterOptions()),
  getCatalogCoach: handle((req) => catalogService.getCoach(req.params.coachId, viewer(req))),
  getCatalogReviews: handle((req) => catalogService.listReviews(req.params.coachId, req.query)),

  // --- клиент: сотрудничество и отзывы
  requestEngagement: handle((req) => engagementsService.requestEngagement(req.user, req.body || {})),
  listMyEngagements: handle((req) => engagementsService.listMine(req.user)),
  getMyAccess: handle((req) => require("../services/clientAccess").getClientAccess(req.user.id)),
  cancelEngagement: handle((req) => engagementsService.cancelByClient(req.user, req.params.id)),
  payEngagement: handle((req) => engagementsService.startPayment(req.user, req.params.id)),
  endEngagement: handle((req) => engagementsService.endEngagement(req.user, req.params.id, req.body || {})),
  upsertReview: handle((req) => reviewsService.upsertMyReview(req.user, req.params.id, req.body || {})),

  // --- тренер: тарифы, заявки, отзывы
  listMyOffers: handle((req) => coachOffersService.listMyOffers(req.user)),
  createOffer: handle((req) => coachOffersService.createOffer(req.user, req.body || {})),
  updateOffer: handle((req) => coachOffersService.updateOffer(req.user, req.params.id, req.body || {})),
  setOfferActive: handle((req) => coachOffersService.setOfferActive(req.user, req.params.id, Boolean(req.body?.isActive))),
  listCoachEngagements: handle((req) => engagementsService.listForCoach(req.user, req.query)),
  acceptEngagement: handle((req) => engagementsService.acceptByCoach(req.user, req.params.id, req.body || {})),
  rejectEngagement: handle((req) => engagementsService.rejectByCoach(req.user, req.params.id, req.body || {})),
  listMyReviewsAsCoach: handle((req) => reviewsService.listMyReviewsAsCoach(req.user)),
  replyToReview: handle((req) => reviewsService.replyAsCoach(req.user, req.params.id, req.body || {})),

  // --- администратор: модерация отзывов
  listReviewsForAdmin: handle((req) => reviewsService.listForAdmin(req.query)),
  setReviewHidden: handle((req) => reviewsService.setHiddenByAdmin(req.user, req.params.id, req.body || {})),
};
