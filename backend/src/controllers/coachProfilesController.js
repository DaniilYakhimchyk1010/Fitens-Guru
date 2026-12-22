const coachProfilesService = require("../services/coachProfilesService");
const { buildUploadUrl } = require("../utils/mediaUrl");

async function updateFromRequest(req, coachId) {
  return coachProfilesService.updateCoachProfile(req.user, coachId, {
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    ageYears: req.body.ageYears,
    achievements: req.body.achievements,
    photoUrl: req.file ? buildUploadUrl("coaches", req.file.filename) : undefined,
  });
}

async function listCoaches(req, res) {
  res.json(await coachProfilesService.listCoaches());
}

async function patchCoachProfile(req, res) {
  res.json(await updateFromRequest(req, req.params.coachId));
}

async function getMyCoachProfile(req, res) {
  res.json(await coachProfilesService.getCoachProfile(req.user.id));
}

async function patchMyCoachProfile(req, res) {
  res.json(await updateFromRequest(req, req.user.id));
}

module.exports = {
  listCoaches,
  patchCoachProfile,
  getMyCoachProfile,
  patchMyCoachProfile,
};
