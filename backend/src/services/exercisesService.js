const exercisesRepository = require("../repositories/exercisesRepository");
const httpError = require("../utils/httpError");

const ALLOWED_MUSCLE_GROUPS = new Set([
  "chest",
  "back",
  "legs",
  "shoulders",
  "arms",
  "core",
  "glutes",
  "full_body",
  "cardio",
  "other",
]);

const ALLOWED_LOAD_TYPES = new Set(["weighted", "bodyweight", "cardio"]);

function normalizeMuscleGroup(value) {
  const raw = value == null ? "" : String(value).trim().toLowerCase();
  return raw;
}

function assertMuscleGroup(value, label = "muscleGroup") {
  const normalized = normalizeMuscleGroup(value);
  if (!normalized || !ALLOWED_MUSCLE_GROUPS.has(normalized)) {
    throw httpError(400, `${label} is invalid`);
  }
  return normalized;
}

function assertLoadType(value, label = "loadType") {
  const normalized = value == null ? "" : String(value).trim().toLowerCase();
  if (!normalized || !ALLOWED_LOAD_TYPES.has(normalized)) {
    throw httpError(400, `${label} is invalid`);
  }
  return normalized;
}

function resolveLoadType(explicitLoadType, muscleGroup) {
  if (explicitLoadType != null && String(explicitLoadType).trim() !== "") {
    return assertLoadType(explicitLoadType);
  }
  if (muscleGroup === "cardio") return "cardio";
  return "weighted";
}

function instructionHasVisibleContent(html) {
  if (html == null) return false;
  const text = String(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\u00a0/g, " ")
    .trim();
  return text.length > 0;
}

async function listExercises() {
  return exercisesRepository.getAllExercises();
}

async function createExercise(data, actor) {
  if (!actor.roles.includes("ADMIN")) {
    throw httpError(403, "Only admin can create exercises");
  }

  const name = data.name ? String(data.name).trim() : "";
  if (!name) {
    throw httpError(400, "name is required");
  }

  const muscleGroup = assertMuscleGroup(data.muscleGroup);
  const loadType = resolveLoadType(data.loadType, muscleGroup);

  if (!instructionHasVisibleContent(data.instructionText)) {
    throw httpError(400, "instructionText is required");
  }

  return exercisesRepository.createExercise({
    muscleGroup,
    loadType,
    name,
    description: data.description,
    instructionText: data.instructionText,
    mediaImageUrl: data.mediaImageUrl,
    mediaVideoUrl: data.mediaVideoUrl,
  });
}

async function updateExercise(id, data, actor) {
  if (!actor.roles.includes("ADMIN")) {
    throw httpError(403, "Only admin can update exercises");
  }

  const patch = {};

  if (data.name !== undefined) {
    const name = String(data.name).trim();
    if (!name) {
      throw httpError(400, "name cannot be empty");
    }
    patch.name = name;
  }

  if (data.muscleGroup !== undefined) {
    patch.muscleGroup = assertMuscleGroup(data.muscleGroup);
  }

  if (data.loadType !== undefined) {
    patch.loadType = assertLoadType(data.loadType);
  } else if (data.muscleGroup !== undefined && patch.muscleGroup === "cardio") {
    patch.loadType = "cardio";
  }

  if (data.description !== undefined) {
    patch.description =
      data.description == null || String(data.description).trim() === ""
        ? null
        : String(data.description).trim();
  }

  if (data.instructionText !== undefined) {
    if (!instructionHasVisibleContent(data.instructionText)) {
      throw httpError(400, "instructionText cannot be empty");
    }
    patch.instructionText = data.instructionText;
  }

  if (data.mediaImageUrl !== undefined) {
    patch.mediaImageUrl = data.mediaImageUrl;
  }

  if (data.mediaVideoUrl !== undefined) {
    patch.mediaVideoUrl = data.mediaVideoUrl;
  }

  const updated = await exercisesRepository.updateExercise(id, patch);
  if (!updated) {
    throw httpError(404, "Exercise not found");
  }
  return updated;
}

async function deleteExercise(id, actor) {
  if (!actor.roles.includes("ADMIN")) {
    throw httpError(403, "Only admin can delete exercises");
  }

  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    throw httpError(400, "Invalid exercise id");
  }

  const deleted = await exercisesRepository.deleteExerciseById(numericId);
  if (!deleted) {
    throw httpError(404, "Exercise not found");
  }
}

module.exports = {
  listExercises,
  createExercise,
  updateExercise,
  deleteExercise,
};
