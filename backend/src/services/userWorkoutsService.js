const pool = require("../db/pool");
const moderationService = require("./moderationService");
const notificationsService = require("./notificationsService");
const { assertClientFeature } = require("./clientAccess");
const {
  addCalendarDaysToYmd,
  calendarCapYmdToday,
  firstWeekdayOnOrAfterYmd,
  normalizeYmdFromDb,
} = require("../utils/todoSessionDate");
const httpError = require("../utils/httpError");

/**
 * Тренировки, которые клиент собирает сам.
 *
 * Статусы: private ──publish──▶ public (или review, если текст сомнительный ──▶ public / rejected).
 * Опубликованную тренировку видят все, другой клиент сохраняет себе копию — оригинал она не меняет.
 * В план тренировка попадает по дням недели: на каждое упражнение — повторяющееся задание client_tasks.
 */
const LIMITS = { title: 100, description: 500, items: 30, workouts: 50, sets: 20, reps: 1000, weight: 500 };
const PAGE = 20;

function parseId(value) {
  if (!/^\d{1,18}$/.test(String(value))) throw httpError(404, "Тренировка не найдена");
  return String(value);
}

function intIn(value, min, max, label) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw httpError(400, `${label}: целое число от ${min} до ${max}`);
  return n;
}

const allowsWeight = (exercise) => exercise.load_type === "weighted" && exercise.muscle_group !== "cardio";

async function withTransaction(fn) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await fn(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

// ——— Чтение ———

const SELECT_WORKOUT = `
  SELECT w.*, u.first_name, u.last_name,
    COALESCE((
      SELECT JSON_AGG(JSON_BUILD_OBJECT(
        'exerciseId', i.exercise_id, 'sets', i.sets, 'reps', i.reps, 'weightKg', i.weight_kg,
        'name', e.name, 'muscleGroup', e.muscle_group, 'loadType', e.load_type, 'imageUrl', e.media_image_url
      ) ORDER BY i.position)
      FROM user_workout_items i JOIN exercises e ON e.id = i.exercise_id
      WHERE i.workout_id = w.id
    ), '[]'::json) AS items,
    ARRAY(
      SELECT DISTINCT t.planned_weekday FROM client_tasks t
      WHERE t.user_workout_id = w.id AND t.client_id = $1 AND t.valid_until IS NULL
      ORDER BY 1
    ) AS weekdays,
    (SELECT c.id FROM user_workouts c WHERE c.source_id = w.id AND c.author_id = $1 ORDER BY c.id LIMIT 1) AS my_copy_id
  FROM user_workouts w JOIN users u ON u.id = w.author_id`;

/** «Иван П.» — полную фамилию автора не показываем. */
function authorName(row) {
  const first = String(row.first_name || "").trim();
  const last = String(row.last_name || "").trim().charAt(0);
  return first ? (last ? `${first} ${last}.` : first) : "Пользователь";
}

function mapWorkout(row, viewerId) {
  const isMine = String(row.author_id) === String(viewerId);
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description || "",
    items: row.items.map((i) => ({ ...i, exerciseId: Number(i.exerciseId) })),
    author: authorName(row),
    isMine,
    copiesCount: row.copies_count,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    ...(isMine
      ? { status: row.status, statusComment: row.status_comment || "", weekdays: row.weekdays.map(Number), isCopy: row.source_id != null }
      : { myCopyId: row.my_copy_id != null ? Number(row.my_copy_id) : null }),
  };
}

async function loadWorkout(id, viewerId, db = pool) {
  const { rows } = await db.query(`${SELECT_WORKOUT} WHERE w.id = $2`, [viewerId, parseId(id)]);
  return rows[0] || null;
}

async function loadOwn(actor, id) {
  const row = await loadWorkout(id, actor.id);
  if (!row || String(row.author_id) !== String(actor.id)) throw httpError(404, "Тренировка не найдена");
  return row;
}

async function listMine(actor) {
  const { rows } = await pool.query(`${SELECT_WORKOUT} WHERE w.author_id = $1 ORDER BY w.updated_at DESC, w.id DESC`, [actor.id]);
  return rows.map((r) => mapWorkout(r, actor.id));
}

async function getOne(actor, id) {
  const row = await loadWorkout(id, actor.id);
  const isMine = row && String(row.author_id) === String(actor.id);
  if (!row || (!isMine && row.status !== "public")) throw httpError(404, "Тренировка не найдена или автор её скрыл");
  return mapWorkout(row, actor.id);
}

async function listPublic(actor, query = {}) {
  const params = [actor.id];
  const where = ["w.status = 'public'", "u.is_active"];
  const q = String(query.q ?? "").trim().slice(0, 100);
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, "\\$&")}%`);
    where.push(`(w.title ILIKE $${params.length} OR EXISTS (
      SELECT 1 FROM user_workout_items i JOIN exercises e ON e.id = i.exercise_id
      WHERE i.workout_id = w.id AND e.name ILIKE $${params.length}))`);
  }
  const muscle = String(query.muscle ?? "").trim();
  if (muscle) {
    params.push(muscle);
    where.push(`EXISTS (SELECT 1 FROM user_workout_items i JOIN exercises e ON e.id = i.exercise_id
      WHERE i.workout_id = w.id AND e.muscle_group = $${params.length})`);
  }
  const order = query.sort === "new" ? "w.published_at DESC, w.id DESC" : "w.copies_count DESC, w.published_at DESC, w.id DESC";
  const offset = Math.min(10000, Math.max(0, Math.trunc(Number(query.offset)) || 0));
  const { rows } = await pool.query(
    `${SELECT_WORKOUT} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT ${PAGE + 1} OFFSET ${offset}`,
    params
  );
  return { items: rows.slice(0, PAGE).map((r) => mapWorkout(r, actor.id)), hasMore: rows.length > PAGE };
}

// ——— Создание и правка ———

async function parseWorkout(body = {}) {
  const title = String(body.title ?? "").trim();
  if (title.length < 3) throw httpError(400, "Название должно быть не короче 3 символов");
  if (title.length > LIMITS.title) throw httpError(400, `Название должно быть не длиннее ${LIMITS.title} символов`);
  const description = String(body.description ?? "").trim();
  if (description.length > LIMITS.description) throw httpError(400, `Описание должно быть не длиннее ${LIMITS.description} символов`);
  const raw = Array.isArray(body.items) ? body.items : [];
  if (!raw.length) throw httpError(400, "Добавьте хотя бы одно упражнение");
  if (raw.length > LIMITS.items) throw httpError(400, `В тренировке может быть не больше ${LIMITS.items} упражнений`);

  const ids = raw.map((i) => intIn(i?.exerciseId, 1, Number.MAX_SAFE_INTEGER, "Упражнение"));
  const { rows } = await pool.query("SELECT id, name, load_type, muscle_group FROM exercises WHERE id = ANY($1::bigint[])", [ids]);
  const byId = new Map(rows.map((r) => [Number(r.id), r]));
  const items = raw.map((i) => {
    const exercise = byId.get(Number(i.exerciseId));
    if (!exercise) throw httpError(400, "Одного из упражнений больше нет в библиотеке");
    const hasWeight = allowsWeight(exercise) && i.weightKg != null && String(i.weightKg).trim() !== "";
    return {
      exerciseId: Number(i.exerciseId),
      sets: intIn(i.sets, 1, LIMITS.sets, `${exercise.name}, подходы`),
      reps: intIn(i.reps, 1, LIMITS.reps, `${exercise.name}, повторы`),
      weightKg: hasWeight ? intIn(i.weightKg, 0, LIMITS.weight, `${exercise.name}, вес`) || null : null,
    };
  });
  return { title, description: description || null, items };
}

async function insertItems(db, workoutId, items) {
  for (const [position, i] of items.entries()) {
    await db.query(
      `INSERT INTO user_workout_items (workout_id, position, exercise_id, sets, reps, weight_kg) VALUES ($1, $2, $3, $4, $5, $6)`,
      [workoutId, position, i.exerciseId, i.sets, i.reps, i.weightKg]
    );
  }
}

async function assertWorkoutsLimit(actor) {
  const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM user_workouts WHERE author_id = $1", [actor.id]);
  if (rows[0].n >= LIMITS.workouts) throw httpError(409, `Можно хранить не больше ${LIMITS.workouts} тренировок. Удалите ненужные`);
}

async function create(actor, body) {
  const data = await parseWorkout(body);
  await assertWorkoutsLimit(actor);
  const id = await withTransaction(async (db) => {
    const { rows } = await db.query(
      "INSERT INTO user_workouts (author_id, title, description) VALUES ($1, $2, $3) RETURNING id",
      [actor.id, data.title, data.description]
    );
    await insertItems(db, rows[0].id, data.items);
    return rows[0].id;
  });
  return mapWorkout(await loadOwn(actor, id), actor.id);
}

/** Куда попадёт текст после проверки: public или review. Запрещённые слова — ошибка. */
async function moderate(workout) {
  const check = await moderationService.assertClean({ "Название": workout.title, "Описание": workout.description });
  return { status: check.verdict === "ok" ? "public" : "review", reason: check.reason };
}

async function reportModeration(actor, workout, result) {
  await moderationService.logEvent({
    entity: "workout",
    entityId: workout.id,
    userId: actor.id,
    title: workout.title,
    decision: result.status === "public" ? "approve" : "review",
    reason: result.reason,
  });
  if (result.status === "review") {
    await notificationsService.notifyAdmins(`Тренировка «${workout.title}» ждёт проверки в разделе «Модерация».`);
  }
}

async function update(actor, id, body) {
  const current = await loadOwn(actor, id);
  const data = await parseWorkout(body);
  const textChanged = data.title !== current.title || (data.description || "") !== (current.description || "");
  // Опубликованный текст проверяем заново; тот, что уже одобрил администратор, без изменений не трогаем.
  const result = ["public", "review"].includes(current.status) && textChanged ? await moderate(data) : null;
  // Из очереди тренировку выпускает администратор, даже если текст поправили.
  if (result && current.status === "review") result.status = "review";
  const status = result ? result.status : current.status;

  await withTransaction(async (db) => {
    await db.query(
      `UPDATE user_workouts SET title = $2, description = $3, status = $4, updated_at = NOW() WHERE id = $1`,
      [current.id, data.title, data.description, status]
    );
    await db.query("DELETE FROM user_workout_items WHERE workout_id = $1", [current.id]);
    await insertItems(db, current.id, data.items);
    const weekdays = current.weekdays.map(Number);
    if (weekdays.length) await syncPlan(db, actor.id, await loadWorkout(current.id, actor.id, db), weekdays);
  });
  if (result && current.status === "public") await reportModeration(actor, { id: current.id, title: data.title }, result);
  return mapWorkout(await loadOwn(actor, id), actor.id);
}

async function remove(actor, id) {
  const current = await loadOwn(actor, id);
  await withTransaction(async (db) => {
    await syncPlan(db, actor.id, current, []);
    await db.query("DELETE FROM user_workouts WHERE id = $1", [current.id]);
  });
}

// ——— Обмен ———

async function setPublished(actor, id, published) {
  const current = await loadOwn(actor, id);
  if (!published) {
    // Иначе отклонённую тренировку можно было бы опубликовать заново без администратора.
    if (current.status === "rejected") return mapWorkout(current, actor.id);
    await pool.query(
      "UPDATE user_workouts SET status = 'private', status_comment = NULL, published_at = NULL WHERE id = $1",
      [current.id]
    );
    return mapWorkout(await loadOwn(actor, id), actor.id);
  }
  if (current.status === "public" || current.status === "review") return mapWorkout(current, actor.id);
  const result = await moderate(current);
  // Тренировку, которую отклонил администратор, повторно проверяет тоже он.
  if (current.status === "rejected") result.status = "review";
  await pool.query(
    `UPDATE user_workouts SET status = $2::varchar, status_comment = NULL, published_at = CASE WHEN $2::varchar = 'public' THEN NOW() END WHERE id = $1`,
    [current.id, result.status]
  );
  await reportModeration(actor, current, result);
  return mapWorkout(await loadOwn(actor, id), actor.id);
}

async function copy(actor, id) {
  const source = await loadWorkout(id, actor.id);
  const isMine = source && String(source.author_id) === String(actor.id);
  if (!source || (!isMine && source.status !== "public")) throw httpError(404, "Тренировка не найдена или автор её скрыл");
  if (!isMine && source.my_copy_id != null) throw httpError(409, "Эта тренировка уже есть в ваших");
  await assertWorkoutsLimit(actor);
  const newId = await withTransaction(async (db) => {
    const title = isMine ? `${source.title.slice(0, LIMITS.title - 8)} (копия)` : source.title;
    const { rows } = await db.query(
      "INSERT INTO user_workouts (author_id, title, description, source_id) VALUES ($1, $2, $3, $4) RETURNING id",
      [actor.id, title, source.description, isMine ? null : source.id]
    );
    await db.query(
      `INSERT INTO user_workout_items (workout_id, position, exercise_id, sets, reps, weight_kg)
       SELECT $1, position, exercise_id, sets, reps, weight_kg FROM user_workout_items WHERE workout_id = $2`,
      [rows[0].id, source.id]
    );
    if (!isMine) await db.query("UPDATE user_workouts SET copies_count = copies_count + 1 WHERE id = $1", [source.id]);
    return rows[0].id;
  });
  return mapWorkout(await loadOwn(actor, newId), actor.id);
}

// ——— План ———

/**
 * Приводит план клиента к дням weekdays. Старые задания закрываются вчерашним днём, чтобы история
 * в календаре сохранилась; выполненные сегодня остаются до конца дня, новые начнутся со следующей недели.
 */
async function syncPlan(db, clientId, workout, weekdays) {
  const today = calendarCapYmdToday();
  const { rows: open } = await db.query(
    "SELECT id, planned_weekday, completed_at, valid_from FROM client_tasks WHERE user_workout_id = $1 AND client_id = $2 AND valid_until IS NULL",
    [workout.id, clientId]
  );
  const doneToday = new Set();
  for (const t of open) {
    const completed = t.completed_at ? normalizeYmdFromDb(t.completed_at) : null;
    if (!completed && (dateYmd(t.valid_from) || "") >= today) {
      await db.query("DELETE FROM client_tasks WHERE id = $1", [t.id]);
      continue;
    }
    if (completed && completed >= today) doneToday.add(Number(t.planned_weekday));
    const until = completed && completed >= today ? completed : addCalendarDaysToYmd(today, -1);
    await db.query("UPDATE client_tasks SET valid_until = $2::date WHERE id = $1", [t.id, until]);
  }

  for (const weekday of weekdays) {
    const from = doneToday.has(weekday) ? addCalendarDaysToYmd(today, 1) : today;
    const validFrom = firstWeekdayOnOrAfterYmd(from, weekday);
    await db.query(
      `INSERT INTO client_training_days (client_id, weekday_code)
       SELECT $1, $2 WHERE NOT EXISTS (SELECT 1 FROM client_training_days WHERE client_id = $1 AND weekday_code = $2)`,
      [clientId, weekday]
    );
    // План выводится от новых заданий к старым, поэтому добавляем с конца.
    for (const i of [...workout.items].reverse()) {
      await db.query(
        `INSERT INTO client_tasks (client_id, user_workout_id, valid_from, planned_weekday, title, exercise_name, exercise_id,
                                   planned_weight_kg, planned_sets, planned_reps)
         VALUES ($1, $2, $3::date, $4, $5, $5, $6, $7, $8, $9)`,
        [clientId, workout.id, validFrom, weekday, i.name, i.exerciseId, i.weightKg, i.sets, i.reps]
      );
    }
  }
}

/** DATE из pg приходит как Date на локальную полночь. */
function dateYmd(value) {
  if (!(value instanceof Date)) return normalizeYmdFromDb(value);
  const p = (n) => String(n).padStart(2, "0");
  return `${value.getFullYear()}-${p(value.getMonth() + 1)}-${p(value.getDate())}`;
}

async function setSchedule(actor, id, body = {}) {
  const current = await loadOwn(actor, id);
  if (!Array.isArray(body.weekdays)) throw httpError(400, "Выберите дни недели");
  const weekdays = [...new Set(body.weekdays.map((d) => intIn(d, 1, 7, "День недели")))].sort();
  // Убрать свою тренировку из плана можно и с тренером, добавить — только без него.
  if (weekdays.length) await assertClientFeature(actor.id, "selfPlan");
  await withTransaction((db) => syncPlan(db, actor.id, current, weekdays));
  return mapWorkout(await loadOwn(actor, id), actor.id);
}

// ——— Администратор ———

async function listForAdmin({ status = "review" } = {}) {
  if (!["review", "public", "rejected"].includes(status)) throw httpError(400, "Статус: review, public или rejected");
  const { rows } = await pool.query(
    `${SELECT_WORKOUT} WHERE w.status = $2 ORDER BY w.updated_at DESC, w.id DESC LIMIT 200`,
    [0, status]
  );
  return Promise.all(
    rows.map(async (r) => ({
      ...mapWorkout(r, 0),
      status: r.status,
      statusComment: r.status_comment || "",
      hits: (await moderationService.checkTexts({ "Название": r.title, "Описание": r.description })).hits,
    }))
  );
}

async function decide(id, action, body = {}) {
  const row = await loadWorkout(id, 0);
  if (!row) throw httpError(404, "Тренировка не найдена");
  if (action === "approve") {
    if (!["review", "rejected"].includes(row.status)) throw httpError(409, "Тренировка не ждёт решения");
    await pool.query(
      "UPDATE user_workouts SET status = 'public', status_comment = NULL, published_at = COALESCE(published_at, NOW()) WHERE id = $1",
      [row.id]
    );
    await notificationsService.notifyUserSafe(row.author_id, `Тренировка «${row.title}» опубликована.`);
  } else if (action === "reject") {
    if (!["review", "public"].includes(row.status)) throw httpError(409, "Тренировка уже не опубликована");
    const comment = String(body.comment ?? "").trim().slice(0, 500);
    if (comment.length < 5) throw httpError(400, "Укажите причину (от 5 символов) — её увидит автор");
    await pool.query("UPDATE user_workouts SET status = 'rejected', status_comment = $2, published_at = NULL WHERE id = $1", [
      row.id,
      comment,
    ]);
    await notificationsService.notifyUserSafe(row.author_id, `Тренировка «${row.title}» не опубликована: ${comment}`);
  } else {
    throw httpError(400, "Действие: approve или reject");
  }
}

module.exports = {
  listMine,
  listPublic,
  getOne,
  create,
  update,
  remove,
  setPublished,
  copy,
  setSchedule,
  listForAdmin,
  decide,
};
