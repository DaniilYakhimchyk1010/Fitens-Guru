/**
 * Демо-тренировки: недельный план с историей за четыре недели и готовые тренировки в «Общих».
 * Сначала заполните библиотеку: node scripts/seed-exercise-content.js
 *
 *   node scripts/seed-workouts.js почта_клиента [почта_второго_клиента]
 *
 * Результаты в истории сгенерированы. Не запускайте скрипт для настоящих клиентов.
 * Прежние задания с теми же упражнениями получают новые подходы и вес, комментарии и история остаются.
 * Повторный запуск не создаёт дублей.
 */
const { prisma, toDbDate } = require("../src/db/prisma");
const pool = require("../src/db/pool");
const todos = require("../src/repositories/workoutTodosRepository");
const logs = require("../src/repositories/workoutLogsRepository");
const userWorkouts = require("../src/services/userWorkoutsService");
const { addCalendarDaysToYmd, firstWeekdayOnOrAfterYmd, localIsoDateFromDate, sessionYmdToUtcNoonIso } = require("../src/utils/todoSessionDate");
const { EXERCISES } = require("./data/exercises");
const { PLANS, WORKOUTS } = require("./data/workouts");

const WEEKS = 4;
const DEFAULT_DAYS = [1, 3, 5];
const sameName = (a, b) => String(a || "").trim().toLowerCase().replace(/ё/g, "е") === b.toLowerCase().replace(/ё/g, "е");

/** Подходы недели: вес растёт, в последнем подходе через раз не хватает одного повтора. */
function sessionSets([, sets, reps, weight, step = 0], week, seed) {
  const load = weight == null ? null : weight - step * (WEEKS - 1 - week);
  const hard = (week + seed) % 2 === 0;
  return Array.from({ length: sets }, (_, i) => ({ weight: load, reps: hard && i === sets - 1 ? reps - 1 : reps }));
}

async function seedPlan(client, plan, exercises) {
  const today = localIsoDateFromDate(new Date());
  const start = addCalendarDaysToYmd(today, -7 * WEEKS);
  const chosen = (await todos.getTrainingDaysByClientId(client.id)).map((d) => Number(d.weekday_code));
  const days = [...chosen, ...DEFAULT_DAYS.filter((d) => !chosen.includes(d))].slice(0, plan.days.length).sort();
  const link = await prisma.coach_clients.findUnique({ where: { client_id: client.id }, select: { coach_id: true } });
  const existing = await prisma.client_tasks.findMany({ where: { client_id: client.id, valid_until: null } });
  const used = new Set();

  for (const [dayIndex, items] of plan.days.entries()) {
    const weekday = days[dayIndex];
    if (!chosen.includes(weekday)) await todos.createTrainingDay(client.id, weekday);
    const first = firstWeekdayOnOrAfterYmd(start, weekday);

    // План выводится от новых заданий к старым, поэтому добавляем с конца.
    for (const [seed, item] of [...items.entries()].reverse()) {
      const [name, sets, reps, weight, , comment] = item;
      const exercise = exercises.get(name);
      const old = existing.find((t) => !used.has(t.id) && t.planned_weekday === weekday && sameName(t.exercise_name || t.title, name));
      const task = old || (await todos.createTodo({ clientId: client.id, plannedWeekday: weekday, title: name }));
      used.add(task.id);
      const taskId = BigInt(task.id);
      await prisma.client_tasks.update({
        where: { id: taskId },
        data: {
          title: name,
          exercise_name: name,
          exercise_id: exercise.id,
          planned_sets: sets,
          planned_reps: reps,
          planned_weight_kg: weight,
          // У прежнего задания остаётся его дата начала, чтобы история в календаре не пропала.
          ...(old ? {} : { valid_from: toDbDate(first) }),
          ...(comment ? { coach_comment: comment } : {}),
        },
      });
      await prisma.workout_logs.updateMany({ where: { task_id: taskId }, data: { exercise_id: exercise.id, exercise_name: name } });
      if (comment && link && !(await prisma.client_task_comments.count({ where: { task_id: taskId, comment_text: comment } }))) {
        await todos.addCoachComment(taskId, link.coach_id, comment);
      }

      for (let week = 0; week < WEEKS; week += 1) {
        const day = addCalendarDaysToYmd(first, 7 * week);
        if (day >= today) break;
        const details = sessionSets(item, week, seed);
        const best = details[0];
        await logs.upsertLog({
          clientId: client.id, taskId, exerciseId: exercise.id, exerciseName: name, performedOn: day,
          weightKg: best.weight, sets: details.length, reps: best.reps, setDetails: details,
        });
        await todos.updateTodoCompletion(taskId, {
          actualWeightKg: best.weight, actualSets: details.length, actualReps: best.reps,
          isCompleted: true, completedAtIso: sessionYmdToUtcNoonIso(day),
        });
      }
    }
  }
  console.log(`План: ${plan.level}, упражнений ${used.size}, дни ${days.join(", ")}`);
}

async function seedWorkouts(client, workouts, exercises) {
  const actor = { id: String(client.id), roles: ["CLIENT"] };
  const mine = await userWorkouts.listMine(actor);
  for (const { title, description, items } of workouts) {
    if (mine.some((w) => w.title === title)) continue;
    const created = await userWorkouts.create(actor, {
      title,
      description,
      items: items.map(([name, sets, reps, weightKg = null]) => ({ exerciseId: Number(exercises.get(name).id), sets, reps, weightKg })),
    });
    const { status } = await userWorkouts.setPublished(actor, created.id, true);
    console.log(`+ «${title}», статус ${status}`);
  }
}

async function main() {
  const emails = process.argv.slice(2);
  if (!emails.length || emails.length > PLANS.length) throw new Error(`Укажите почту клиента, от 1 до ${PLANS.length}`);
  // В базе упражнение может называться по-другому: ищем и по запасным названиям.
  const rows = await prisma.exercises.findMany({ orderBy: { id: "asc" } });
  const exercises = new Map();
  for (const { name, aliases = [] } of EXERCISES) {
    const found = rows.find((row) => [name, ...aliases].some((x) => sameName(row.name, x)));
    if (found) exercises.set(name, found);
  }
  const needed = [...PLANS.flatMap((p) => p.days.flat()), ...WORKOUTS.flat().flatMap((w) => w.items)].map(([name]) => name);
  const missing = [...new Set(needed)].filter((name) => !exercises.has(name));
  if (missing.length) throw new Error(`Нет в библиотеке: ${missing.join(", ")}. Запустите scripts/seed-exercise-content.js`);

  for (const [i, email] of emails.entries()) {
    const client = await prisma.users.findFirst({ where: { email, user_roles: { some: { role: { code: "CLIENT" } } } }, select: { id: true } });
    if (!client) throw new Error(`Клиент не найден: ${email}`);
    await seedPlan(client, PLANS[i], exercises);
    await seedWorkouts(client, WORKOUTS[i], exercises);
  }
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
