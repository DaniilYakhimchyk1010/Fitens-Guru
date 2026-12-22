const { prisma, Prisma, toDbDate, toId, toPgRow } = require("../db/prisma");

/** Записать (или исправить) выполнение задания за день. */
async function upsertLog({ clientId, taskId, exerciseId, exerciseName, performedOn, weightKg, sets, reps, setDetails = null }) {
  const day = { task_id: toId(taskId), performed_on: toDbDate(performedOn) };
  const data = {
    exercise_id: exerciseId ? toId(exerciseId) : null,
    exercise_name: exerciseName,
    weight_kg: weightKg,
    sets,
    reps,
    set_details: setDetails ?? Prisma.DbNull,
  };
  await prisma.workout_logs.upsert({
    where: { task_id_performed_on: day },
    create: { ...day, client_id: toId(clientId), ...data },
    update: data,
  });
}

/** Снять отметку: за конкретный день или, если день не передан, последнюю. */
async function deleteLog(taskId, performedOn) {
  const where = { task_id: toId(taskId) };
  if (performedOn) {
    await prisma.workout_logs.deleteMany({ where: { ...where, performed_on: toDbDate(performedOn) } });
    return;
  }
  const last = await prisma.workout_logs.findFirst({
    where,
    orderBy: [{ performed_on: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  if (last) await prisma.workout_logs.deleteMany({ where: { id: last.id } });
}

async function listForClient(clientId) {
  const logs = await prisma.workout_logs.findMany({
    where: { client_id: toId(clientId) },
    orderBy: [{ performed_on: "asc" }, { id: "asc" }],
    select: {
      exercise_id: true,
      exercise_name: true,
      performed_on: true,
      weight_kg: true,
      sets: true,
      reps: true,
      set_details: true,
    },
  });
  // Связи с exercises в schema.prisma нет: группу мышц и тип нагрузки берём вторым запросом.
  const ids = [...new Set(logs.map((l) => l.exercise_id).filter((id) => id != null))];
  const exercises = await prisma.exercises.findMany({
    where: { id: { in: ids } },
    select: { id: true, muscle_group: true, load_type: true },
  });
  const byId = new Map(exercises.map((e) => [e.id, e]));
  return logs.map((log) => {
    const exercise = byId.get(log.exercise_id);
    return toPgRow(
      { ...log, muscle_group: exercise?.muscle_group ?? null, load_type: exercise?.load_type ?? null },
      ["performed_on"]
    );
  });
}

module.exports = { upsertLog, deleteLog, listForClient };
