const coachListingService = require("../services/coachListingService");
const handle = require("../utils/handle");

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
