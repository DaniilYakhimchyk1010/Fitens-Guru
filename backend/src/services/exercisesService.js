const exercisesRepository = require("../repositories/exercisesRepository");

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
    const error = new Error(`${label} is invalid`);
    error.statusCode = 400;
    throw error;
  }
  return normalized;
}

function assertLoadType(value, label = "loadType") {
  const normalized = value == null ? "" : String(value).trim().toLowerCase();
  if (!normalized || !ALLOWED_LOAD_TYPES.has(normalized)) {
    const error = new Error(`${label} is invalid`);
    error.statusCode = 400;
    throw error;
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
    const error = new Error("Only admin can create exercises");
    error.statusCode = 403;
    throw error;
  }

  const name = data.name ? String(data.name).trim() : "";
  if (!name) {
    const error = new Error("name is required");
    error.statusCode = 400;
    throw error;
  }

  const muscleGroup = assertMuscleGroup(data.muscleGroup);
  const loadType = resolveLoadType(data.loadType, muscleGroup);

  if (!instructionHasVisibleContent(data.instructionText)) {
    const error = new Error("instructionText is required");
    error.statusCode = 400;
    throw error;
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
    const error = new Error("Only admin can update exercises");
    error.statusCode = 403;
    throw error;
  }

  const patch = {};

  if (data.name !== undefined) {
    const name = String(data.name).trim();
    if (!name) {
      const error = new Error("name cannot be empty");
      error.statusCode = 400;
      throw error;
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
      const error = new Error("instructionText cannot be empty");
      error.statusCode = 400;
      throw error;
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
    const error = new Error("Exercise not found");
    error.statusCode = 404;
    throw error;
  }
  return updated;
}

async function deleteExercise(id, actor) {
  if (!actor.roles.includes("ADMIN")) {
    const error = new Error("Only admin can delete exercises");
    error.statusCode = 403;
    throw error;
  }

  const numericId = Number(id);
  if (!Number.isFinite(numericId) || numericId <= 0) {
    const error = new Error("Invalid exercise id");
    error.statusCode = 400;
    throw error;
  }

  const deleted = await exercisesRepository.deleteExerciseById(numericId);
  if (!deleted) {
    const error = new Error("Exercise not found");
    error.statusCode = 404;
    throw error;
  }
}

module.exports = {
  listExercises,
  createExercise,
  updateExercise,
  deleteExercise,
};
