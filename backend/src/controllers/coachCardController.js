const coachCardService = require("../services/coachCardService");
const coachCapacityService = require("../services/coachCapacityService");
const path = require("path");
const { buildUploadUrl } = require("../utils/mediaUrl");
const { removeFile } = require("../utils/fileStorage");

/** Если операция не удалась, загруженный файл не нужен — удаляем, чтобы не копить мусор. */
function discardUpload(req) {
  if (req.file) removeFile(path.basename(req.file.destination), req.file.filename);
}

function handle(fn) {
  return async (req, res, next) => {
    try {
      res.json(await fn(req));
    } catch (error) {
      discardUpload(req);
      next(error);
    }
  };
}

module.exports = {
  getDictionaries: handle(() => coachCardService.getDictionaries()),

  // --- тренер: своя карточка
  getMyCapacity: handle((req) => coachCapacityService.getCapacity(req.user.id)),
  setMyCapacity: handle((req) => coachCapacityService.setMyLimit(req.user, req.body || {})),
  getMyCard: handle((req) => coachCardService.getMyCard(req.user)),
  updateMyCard: handle((req) =>
    coachCardService.updateMyCard(
      req.user,
      req.body || {},
      req.file ? buildUploadUrl("coaches", req.file.filename) : undefined
    )
  ),
  setMySpecializations: handle((req) => coachCardService.setMySpecializations(req.user, req.body)),
  addMyCertificate: handle((req) =>
    coachCardService.addMyCertificate(
      req.user,
      req.body || {},
      req.file ? buildUploadUrl("certificates", req.file.filename) : undefined
    )
  ),
  deleteMyCertificate: handle((req) => coachCardService.deleteMyCertificate(req.user, req.params.certificateId)),
  submitMyCard: handle((req) => coachCardService.submitMyCard(req.user)),

  // --- администратор: модерация
  listModerationQueue: handle((req) => coachCardService.listModerationQueue(req.query.status)),
  getCardForModeration: handle((req) => coachCardService.getCardForModeration(req.params.coachId)),
  moderate: handle((req) =>
    coachCardService.moderate(req.user, req.params.coachId, req.params.action, req.body || {})
  ),
  setCertificateVerified: handle((req) =>
    coachCardService.setCertificateVerified(req.params.certificateId, req.body?.verified)
  ),
};
