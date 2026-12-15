const coachProfilesService = require("../services/coachProfilesService");
const { buildUploadUrl } = require("../utils/mediaUrl");

async function listCoachProfiles(req, res, next) {
  try {
    const coaches = await coachProfilesService.listPublicCoachProfiles({
      userId: req.session?.userId,
      roles: req.session?.roles,
    });
    res.json(coaches);
  } catch (error) {
    next(error);
  }
}

async function patchCoachProfile(req, res, next) {
  try {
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
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listCoachProfiles,
  patchCoachProfile,
};
