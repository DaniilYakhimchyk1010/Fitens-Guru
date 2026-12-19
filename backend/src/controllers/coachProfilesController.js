const coachProfilesService = require("../services/coachProfilesService");
const { buildUploadUrl } = require("../utils/mediaUrl");

async function listCoachProfiles(req, res) {
  const coaches = await coachProfilesService.listPublicCoachProfiles({
    userId: req.session?.userId,
    roles: req.session?.roles,
  });
  res.json(coaches);
}

async function patchCoachProfile(req, res) {
  const photoFile = req.file;
  const photoUrl = photoFile ? buildUploadUrl("coaches", photoFile.filename) : undefined;

  const payload = {
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    ageYears: req.body.ageYears,
    achievements: req.body.achievements,
    photoUrl,
  };

  const updated = await coachProfilesService.updateCoachProfile(
    req.user,
    req.params.userId,
    payload
  );
  res.json(updated);
}

module.exports = {
  listCoachProfiles,
  patchCoachProfile,
};
