const { prisma, toId, toPgRow } = require("../db/prisma");
const httpError = require("../utils/httpError");

async function getAllExercises() {
  const rows = await prisma.exercises.findMany({
    orderBy: [{ muscle_group: "asc" }, { name: "asc" }, { id: "desc" }],
  });
  return rows.map((row) => toPgRow(row));
}

async function getExerciseById(id) {
  return toPgRow(await prisma.exercises.findUnique({ where: { id: toId(id) } }));
}

async function createExercise(payload) {
  const row = await prisma.exercises.create({
    data: {
      muscle_group: payload.muscleGroup,
      load_type: payload.loadType || "weighted",
      name: payload.name,
      description: payload.description || null,
      instruction_text: payload.instructionText || null,
      media_image_url: payload.mediaImageUrl || null,
      media_video_url: payload.mediaVideoUrl || null,
    },
  });
  return toPgRow(row);
}

/** Меняются только переданные поля: undefined Prisma пропускает. */
async function updateExercise(id, patch) {
  if (Object.values(patch).every((value) => value === undefined)) return getExerciseById(id);
  const [row] = await prisma.exercises.updateManyAndReturn({
    where: { id: toId(id) },
    data: {
      name: patch.name,
      muscle_group: patch.muscleGroup,
      load_type: patch.loadType,
      description: patch.description,
      instruction_text: patch.instructionText,
      media_image_url: patch.mediaImageUrl,
      media_video_url: patch.mediaVideoUrl,
    },
  });
  return toPgRow(row);
}

async function deleteExerciseById(id) {
  try {
    const { count } = await prisma.exercises.deleteMany({ where: { id: toId(id) } });
    return count > 0;
  } catch (e) {
    if (e.code === "P2003") {
      throw httpError(
        409,
        "Упражнение нельзя удалить: оно используется в шаблоне программы или в других связанных данных."
      );
    }
    throw e;
  }
}

module.exports = {
  getAllExercises,
  getExerciseById,
  createExercise,
  updateExercise,
  deleteExerciseById,
};
