const clientProfilesService = require("../services/clientProfilesService");
const { buildUploadUrl } = require("../utils/mediaUrl");

async function getMyProfile(req, res, next) {
  try {
    const profile = await clientProfilesService.getMyClientProfile(req.user.id);
    res.json(profile);
  } catch (error) {
    next(error);
  }
}

async function patchMyProfile(req, res, next) {
  try {
    const photoFile = req.file;
    const photoUrl = photoFile ? buildUploadUrl("clients", photoFile.filename) : undefined;

    const updated = await clientProfilesService.updateMyClientProfile(req.user.id, {
      firstName: req.body.firstName,
      lastName: req.body.lastName,
      birthDate: req.body.birthDate,
      trainingGoal: req.body.trainingGoal,
      heightCm: req.body.heightCm,
      weightKg: req.body.weightKg,
      photoUrl,
    });
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getMyProfile,
  patchMyProfile,
};
