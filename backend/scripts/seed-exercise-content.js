/**
 * Библиотека упражнений: добавляет недостающие, у существующих заполняет только пустые поля.
 * Заодно убирает пометку «тест» из названий упражнений, заданий и тренировок. Повторный запуск безопасен.
 *
 *   node scripts/seed-exercise-content.js
 *   docker compose exec backend node scripts/seed-exercise-content.js
 *
 * Видео — ролики YouTube (встраиваются плеером в инструкции к упражнению).
 */
const fs = require("fs");
const path = require("path");
const { prisma } = require("../src/db/prisma");
const { EXERCISES } = require("./data/exercises");

const IMAGES_DIR = path.resolve(__dirname, "../uploads/exercises");
const NAME_COLUMNS = [
  ["exercises", "name"],
  ["client_tasks", "title"],
  ["client_tasks", "exercise_name"],
  ["workout_logs", "exercise_name"],
  ["user_workouts", "title"],
  ["client_programs", "name"],
];

/** «Планка (тест)» → «Планка». Слова вроде «тестостерон» не трогает, пустым название не делает. */
function withoutTestMark(name) {
  const cleaned = name
    .replace(/[([]\s*(?:тест|test)\s*[\])]/giu, " ")
    .replace(/(?<!\p{L})(?:тест(?:ов(?:ая|ый|ое|ые))?|test)(?!\p{L})/giu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:,]+|[\s\-–—:,]+$/g, "");
  return cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : name;
}

async function removeTestMarks() {
  for (const [table, column] of NAME_COLUMNS) {
    const rows = await prisma[table].findMany({
      where: { OR: ["тест", "test"].map((word) => ({ [column]: { contains: word, mode: "insensitive" } })) },
      select: { id: true, [column]: true },
    });
    for (const row of rows) {
      const name = withoutTestMark(row[column]);
      if (name === row[column]) continue;
      await prisma[table].update({ where: { id: row.id }, data: { [column]: name } });
      console.log(`✎ ${row[column]} → ${name}`);
    }
  }
}

async function fillLibrary() {
  for (const item of EXERCISES) {
    const names = [item.name, ...(item.aliases || [])];
    const rows = await prisma.exercises.findMany({
      where: { OR: names.map((name) => ({ name: { equals: name, mode: "insensitive" } })) },
    });
    const image = item.image && fs.existsSync(path.join(IMAGES_DIR, item.image)) ? `/api/uploads/exercises/${item.image}` : null;
    const content = {
      description: item.description,
      instruction_text: item.instruction,
      media_image_url: image,
      media_video_url: item.video || null,
    };
    if (!rows.length) {
      await prisma.exercises.create({
        data: { name: item.name, muscle_group: item.muscleGroup, load_type: item.loadType, ...content },
      });
      console.log(`+ ${item.name}`);
    }
    for (const row of rows) {
      const empty = Object.entries(content).filter(([field, value]) => value && !row[field]);
      if (!empty.length) continue;
      await prisma.exercises.update({ where: { id: row.id }, data: Object.fromEntries(empty) });
      console.log(`✓ ${row.name}: ${empty.map(([field]) => field).join(", ")}`);
    }
  }
}

if (require.main === module) {
  removeTestMarks()
    .then(fillLibrary)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { withoutTestMark };
