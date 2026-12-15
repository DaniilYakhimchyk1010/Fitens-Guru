const exercisesService = require("../services/exercisesService");
const exercisesRepository = require("../repositories/exercisesRepository");
const env = require("../config/env");
const { sanitizeExerciseInstruction } = require("../utils/sanitizeExerciseInstruction");
const { parseExternalVideoUrl } = require("../utils/externalVideoUrl");

function publicBaseUrl(req) {
  if (env.publicApiBaseUrl) {
    return env.publicApiBaseUrl;
  }
  return `${req.protocol}://${req.get("host")}`;
}

async function getExercises(req, res, next) {
  try {
    const exercises = await exercisesService.listExercises();
    res.json(exercises);
  } catch (error) {
    next(error);
  }
}

async function postExercise(req, res, next) {
  try {
    const base = publicBaseUrl(req);
    const imageFile = req.files?.image?.[0];
    const videoFile = req.files?.video?.[0];
    const mediaImageUrlFromFile = imageFile
      ? `${base}/api/uploads/exercises/${encodeURIComponent(imageFile.filename)}`
      : null;
    const mediaVideoUrlFromFile = videoFile
      ? `${base}/api/uploads/exercises/${encodeURIComponent(videoFile.filename)}`
      : null;

    const trim = (value) => (value == null ? "" : String(value).trim());

    const payload = {
      muscleGroup: trim(req.body.muscleGroup),
      loadType: trim(req.body.loadType) || null,
      name: trim(req.body.name),
      description: trim(req.body.description) || null,
      instructionText: sanitizeExerciseInstruction(req.body.instructionText),
      mediaImageUrl: mediaImageUrlFromFile || null,
      // Файл важнее ссылки: если загружены оба, остаётся файл.
      mediaVideoUrl: mediaVideoUrlFromFile || parseExternalVideoUrl(req.body.videoUrl),
    };

    const created = await exercisesService.createExercise(payload, req.user);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
}

async function patchExercise(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id) || id <= 0) {
      const error = new Error("Invalid exercise id");
      error.statusCode = 400;
      throw error;
    }

    const existing = await exercisesRepository.getExerciseById(id);
    if (!existing) {
      const error = new Error("Exercise not found");
      error.statusCode = 404;
      throw error;
    }

    const base = publicBaseUrl(req);
    const imageFile = req.files?.image?.[0];
    const videoFile = req.files?.video?.[0];

    const trim = (value) => (value == null ? "" : String(value).trim());

    const patchPayload = {};

    if (req.body.name !== undefined) {
      patchPayload.name = trim(req.body.name);
    }
    if (req.body.muscleGroup !== undefined) {
      patchPayload.muscleGroup = trim(req.body.muscleGroup);
    }
    if (req.body.loadType !== undefined) {
      patchPayload.loadType = trim(req.body.loadType);
    }
    if (req.body.description !== undefined) {
      patchPayload.description = trim(req.body.description) || null;
    }
    if (req.body.instructionText !== undefined) {
      patchPayload.instructionText = sanitizeExerciseInstruction(req.body.instructionText);
    }

    const clearImage = req.body.clearImage === "true" || req.body.clearImage === true;
    const clearVideo = req.body.clearVideo === "true" || req.body.clearVideo === true;

    if (imageFile) {
      patchPayload.mediaImageUrl = `${base}/api/uploads/exercises/${encodeURIComponent(imageFile.filename)}`;
    } else if (clearImage) {
      patchPayload.mediaImageUrl = null;
    }

    if (videoFile) {
      patchPayload.mediaVideoUrl = `${base}/api/uploads/exercises/${encodeURIComponent(videoFile.filename)}`;
    } else if (req.body.videoUrl !== undefined && String(req.body.videoUrl).trim() !== "") {
      patchPayload.mediaVideoUrl = parseExternalVideoUrl(req.body.videoUrl);
    } else if (clearVideo) {
      patchPayload.mediaVideoUrl = null;
    }

    const updated = await exercisesService.updateExercise(id, patchPayload, req.user);
    res.json(updated);
  } catch (error) {
    next(error);
  }
}

async function deleteExercise(req, res, next) {
  try {
    const id = Number(req.params.id);
    await exercisesService.deleteExercise(id, req.user);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getExercises,
  postExercise,
  patchExercise,
  deleteExercise,
};
