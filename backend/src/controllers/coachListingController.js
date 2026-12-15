const coachListingService = require("../services/coachListingService");

function handle(fn) {
  return async (req, res, next) => {
    try {
      res.json(await fn(req));
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  // --- тренер: размещение в каталоге
  getMyListing: handle((req) => coachListingService.getMyListing(req.user)),
  startCheckout: handle((req) => coachListingService.startCheckout(req.user, req.body || {})),

  // --- учебная касса (провайдер mock): только владелец счёта
  getMockCheckout: handle((req) => coachListingService.getMockCheckout(req.user, req.params.token)),
  completeMockCheckout: handle((req) =>
    coachListingService.completeMockCheckout(req.user, req.params.token, req.body || {})
  ),
};
