const clientProfilesService = require("../services/clientProfilesService");
const { buildUploadUrl } = require("../utils/mediaUrl");

async function getMyProfile(req, res) {
  const profile = await clientProfilesService.getMyClientProfile(req.user.id);
  res.json(profile);
}

async function patchMyProfile(req, res) {
  const photoFile = req.file;
  const photoUrl = photoFile ? buildUploadUrl("clients", photoFile.filename) : undefined;

  const updated = await clientProfilesService.updateMyClientProfile(req.user.id, {
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    birthDate: req.body.birthDate,
    trainingGoal: req.body.trainingGoal,
    height: req.body.height,
    weight: req.body.weight,
    photoUrl,
  });
  res.json(updated);
}

module.exports = {
  getMyProfile,
  patchMyProfile,
};
