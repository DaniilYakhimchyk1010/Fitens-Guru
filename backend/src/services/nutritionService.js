const pool = require("../db/pool");
const { assertClientFeature } = require("./clientAccess");
const notificationsService = require("./notificationsService");
const { calendarCapYmdToday, addCalendarDaysToYmd, parseYmdToLocalDate } = require("../utils/todoSessionDate");
const httpError = require("../utils/httpError");

/**
 * Питание: справочник продуктов, план тренера (нормы и меню по дням недели) и дневник клиента.
 * Калории и БЖУ порции считает сервер по продукту и граммам и сохраняет снимком.
 */

const MEALS = ["breakfast", "lunch", "snack", "dinner"];
const MAX_PLAN_ITEMS = 350;
const DIARY_DAYS = 7;
const NOTIFY_PAUSE_MIN = 10;

function parseId(value, message) {
  if (!/^\d{1,18}$/.test(String(value ?? ""))) throw httpError(404, message);
  return String(value);
}

function int(value, label, min, max) {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) throw httpError(400, `${label}: целое число от ${min} до ${max}`);
  return n;
}
const optionalInt = (value, label, min, max) => (value == null || value === "" ? null : int(value, label, min, max));

function number(value, label, max) {
  if (value == null || value === "") return 0;
  const n = Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > max) throw httpError(400, `${label}: число от 0 до ${max}`);
  return Math.round(n * 10) / 10;
}

function text(value, label, max, { required = false } = {}) {
  const s = String(value ?? "").trim();
  if (required && !s) throw httpError(400, `${label}: заполните поле`);
  if (s.length > max) throw httpError(400, `${label}: до ${max} символов`);
  return s;
}

function parseDate(value) {
  if (value == null || value === "") return calendarCapYmdToday();
  const s = String(value);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? parseYmdToLocalDate(s) : null;
  if (!d || d.getDate() !== Number(s.slice(8))) throw httpError(400, "Неверная дата");
  return s;
}

/** Запас в день: у клиента и сервера могут отличаться часовые пояса. */
function assertNotFuture(date) {
  if (date > addCalendarDaysToYmd(calendarCapYmdToday(), 1)) throw httpError(400, "Нельзя записать еду на будущую дату");
}

const weekdayOf = (ymd) => ((parseYmdToLocalDate(ymd).getDay() + 6) % 7) + 1;
const r1 = (n) => Math.round(n * 10) / 10;

function portion(food, portionSize) {
  const k = portionSize / 100;
  return {
    calories: Math.round(Number(food.calories) * k),
    protein: r1(Number(food.protein) * k),
    fat: r1(Number(food.fat) * k),
    carbs: r1(Number(food.carbs) * k),
  };
}

function sum(list) {
  const t = { calories: 0, protein: 0, fat: 0, carbs: 0 };
  for (const x of list) for (const key of Object.keys(t)) t[key] += Number(x[key]) || 0;
  for (const key of Object.keys(t)) t[key] = r1(t[key]);
  return t;
}

const nutrients = (r) => ({
  calories: Number(r.calories) || 0,
  protein: Number(r.protein) || 0,
  fat: Number(r.fat) || 0,
  carbs: Number(r.carbs) || 0,
});

// ——— Продукты ———

const mapFood = (r, userId) => ({
  id: Number(r.id),
  name: r.name,
  ...nutrients(r),
  isMine: r.owner_id != null && String(r.owner_id) === String(userId),
});

async function assertNutritionUser(actor) {
  if (!actor.roles.includes("COACH")) await assertClientFeature(actor.id, "nutrition");
}

async function searchFoods(actor, { q = "" } = {}) {
  await assertNutritionUser(actor);
  const query = String(q).trim().slice(0, 100).toLowerCase().replace(/ё/g, "е");
  const pattern = query.replace(/[\\%_]/g, "\\$&");
  const { rows } = await pool.query(
    `SELECT * FROM foods
     WHERE (owner_id IS NULL OR owner_id = $1) AND REPLACE(LOWER(name), 'ё', 'е') LIKE '%' || $2 || '%'
     ORDER BY (owner_id IS NOT NULL) DESC, (REPLACE(LOWER(name), 'ё', 'е') LIKE $2 || '%') DESC, name
     LIMIT 60`,
    [actor.id, pattern]
  );
  return rows.map((r) => mapFood(r, actor.id));
}

async function createFood(actor, body = {}) {
  await assertNutritionUser(actor);
  const name = text(body.name, "Название", 120, { required: true });
  const values = {
    calories: int(body.calories, "Калории", 0, 1000),
    protein: number(body.protein, "Белки", 100),
    fat: number(body.fat, "Жиры", 100),
    carbs: number(body.carbs, "Углеводы", 100),
  };
  if (values.protein + values.fat + values.carbs > 100) {
    throw httpError(400, "Белков, жиров и углеводов вместе не может быть больше 100 г на 100 г продукта");
  }
  const { rows } = await pool.query(
    `INSERT INTO foods (owner_id, name, calories, protein, fat, carbs) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT DO NOTHING RETURNING *`,
    [actor.id, name, values.calories, values.protein, values.fat, values.carbs]
  );
  if (!rows[0]) throw httpError(409, "У вас уже есть продукт с таким названием");
  return mapFood(rows[0], actor.id);
}

async function deleteFood(actor, id) {
  const { rowCount } = await pool.query("DELETE FROM foods WHERE id = $1 AND owner_id = $2", [
    parseId(id, "Продукт не найден"),
    actor.id,
  ]);
  if (!rowCount) throw httpError(404, "Продукт не найден");
}

/** Продукты по id, доступные пользователю: Map id → строка. */
async function loadFoods(db, userId, ids) {
  if (!ids.length) return new Map();
  const { rows } = await db.query(
    "SELECT * FROM foods WHERE id = ANY($1::bigint[]) AND (owner_id IS NULL OR owner_id = $2)",
    [ids, userId]
  );
  return new Map(rows.map((r) => [String(r.id), r]));
}

// ——— План ———

const mapItem = (r) => ({
  id: Number(r.id),
  weekday: r.weekday,
  meal: r.meal,
  foodId: r.food_id != null ? Number(r.food_id) : null,
  name: r.name,
  portionSize: r.portion_size,
  ...nutrients(r),
});

async function loadPlan(db, clientId, coachId) {
  const { rows } = await db.query(
    "SELECT *, created_at::date::text AS created_day FROM nutrition_plans WHERE client_id = $1 AND coach_id = $2",
    [clientId, coachId]
  );
  if (!rows[0]) return null;
  const p = rows[0];
  const items = await db.query("SELECT * FROM nutrition_plan_items WHERE plan_id = $1 ORDER BY weekday, position, id", [p.id]);
  return {
    target: { calories: p.calories, protein: p.protein, fat: p.fat, carbs: p.carbs },
    comment: p.comment || "",
    updatedAt: p.updated_at,
    createdDay: p.created_day,
    items: items.rows.map(mapItem),
  };
}

async function assertCoachOf(actor, clientId) {
  const id = parseId(clientId, "Клиент не найден");
  const access = await assertClientFeature(id, "nutrition").catch((err) => {
    if (err.code === "FEATURE_UNAVAILABLE") err.message = "Питание не входит в тариф этого клиента";
    throw err;
  });
  if (String(access.coachId) !== String(actor.id)) throw httpError(404, "Клиент не найден");
  return id;
}

async function getPlanForCoach(actor, clientId) {
  const id = await assertCoachOf(actor, clientId);
  return (await loadPlan(pool, id, actor.id)) || { target: {}, comment: "", updatedAt: null, items: [] };
}

async function savePlan(actor, clientId, body = {}) {
  const id = await assertCoachOf(actor, clientId);
  const target = body.target || {};
  const values = [
    optionalInt(target.calories, "Калории", 500, 10000),
    optionalInt(target.protein, "Белки", 0, 1000),
    optionalInt(target.fat, "Жиры", 0, 1000),
    optionalInt(target.carbs, "Углеводы", 0, 2000),
    text(body.comment, "Комментарий", 1000) || null,
  ];
  if (!Array.isArray(body.items)) throw httpError(400, "Меню не передано");
  if (body.items.length > MAX_PLAN_ITEMS) throw httpError(400, `В меню не больше ${MAX_PLAN_ITEMS} позиций`);
  const items = body.items.map((i) => {
    if (!MEALS.includes(i?.meal)) throw httpError(400, "Неизвестный приём пищи");
    return {
      id: i.id != null ? parseId(i.id, "Позиция меню не найдена") : null,
      copyOf: i.copyOf != null ? parseId(i.copyOf, "Позиция меню не найдена") : null,
      foodId: i.foodId != null ? parseId(i.foodId, "Продукт не найден") : null,
      weekday: int(i.weekday, "День недели", 1, 7),
      meal: i.meal,
      portionSize: int(i.portionSize, "Вес порции, г", 1, 5000),
    };
  });

  const db = await pool.connect();
  let notify = false;
  try {
    await db.query("BEGIN");
    await db.query("INSERT INTO nutrition_plans (client_id, coach_id, updated_at) VALUES ($1, $2, 'epoch') ON CONFLICT DO NOTHING", [
      id,
      actor.id,
    ]);
    const { rows } = await db.query(
      `SELECT id, updated_at < NOW() - make_interval(mins => $3) AS stale
       FROM nutrition_plans WHERE client_id = $1 AND coach_id = $2 FOR UPDATE`,
      [id, actor.id, NOTIFY_PAUSE_MIN]
    );
    const planId = rows[0].id;
    notify = rows[0].stale;
    await db.query(
      `UPDATE nutrition_plans SET calories = $2, protein = $3, fat = $4, carbs = $5, comment = $6, updated_at = NOW()
       WHERE id = $1`,
      [planId, ...values]
    );

    const current = await db.query("SELECT * FROM nutrition_plan_items WHERE plan_id = $1", [planId]);
    const byId = new Map(current.rows.map((r) => [String(r.id), r]));
    const foods = await loadFoods(db, actor.id, [...new Set(items.map((i) => i.foodId).filter(Boolean))]);

    // Позиции сохраняют id: на них ссылаются отметки «съедено» в дневнике.
    const keep = [];
    let position = 0;
    for (const item of items) {
      const old = item.id ? byId.get(item.id) : null;
      if (item.id && (!old || keep.includes(item.id))) throw httpError(409, "Меню изменилось. Откройте его заново");
      const food = item.foodId ? foods.get(item.foodId) : null;
      // Продукт удалён из справочника — считаем по снимку этой позиции или той, с которой её скопировали.
      const snapshot = old || byId.get(item.copyOf);
      const base = food ? { row: food, portionSize: 100 } : snapshot ? { row: snapshot, portionSize: snapshot.portion_size } : null;
      if (!base) throw httpError(400, "Продукт не найден. Выберите его заново");
      const n = portion(base.row, (item.portionSize * 100) / base.portionSize);
      const row = [item.weekday, item.meal, position++, food ? item.foodId : null, base.row.name, item.portionSize, n.calories, n.protein, n.fat, n.carbs];
      if (old) {
        keep.push(item.id);
        await db.query(
          `UPDATE nutrition_plan_items SET weekday = $2, meal = $3, position = $4, food_id = $5, name = $6, portion_size = $7,
                  calories = $8, protein = $9, fat = $10, carbs = $11 WHERE id = $1`,
          [item.id, ...row]
        );
      } else {
        const created = await db.query(
          `INSERT INTO nutrition_plan_items (plan_id, weekday, meal, position, food_id, name, portion_size, calories, protein, fat, carbs)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [planId, ...row]
        );
        keep.push(String(created.rows[0].id));
      }
    }
    await db.query("DELETE FROM nutrition_plan_items WHERE plan_id = $1 AND NOT (id = ANY($2::bigint[]))", [planId, keep]);
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
  if (notify) await notificationsService.notifyUserSafe(id, "Тренер обновил ваш план питания. Он в разделе «Питание».");
  return loadPlan(pool, id, actor.id);
}

// ——— Дневник ———

const mapEntry = (r) => ({
  id: Number(r.id),
  date: r.day,
  mealType: MEALS.includes(r.meal_type) ? r.meal_type : "other",
  foodId: r.food_id != null ? Number(r.food_id) : null,
  planItemId: r.plan_item_id != null ? Number(r.plan_item_id) : null,
  name: r.name,
  portionSize: r.portion_size,
  ...nutrients(r),
});

async function listEntries(userId, from, to) {
  const { rows } = await pool.query(
    `SELECT *, entry_date::text AS day FROM food_entries
     WHERE user_id = $1 AND entry_date BETWEEN $2::date AND $3::date ORDER BY entry_date, id`,
    [userId, from, to]
  );
  return rows.map(mapEntry);
}

/** День дневника: меню с отметками «съедено», свои записи и итог. */
function buildDay(date, plan, entries) {
  const eaten = new Map(entries.filter((e) => e.planItemId).map((e) => [e.planItemId, e]));
  const planned = (plan?.items || []).filter((i) => i.weekday === weekdayOf(date)).map((i) => ({ ...i, eaten: eaten.has(i.id) }));
  const inPlan = new Set(planned.map((i) => i.id));
  return {
    date,
    planned,
    entries: entries.filter((e) => !inPlan.has(e.planItemId)),
    totals: sum(entries),
    plannedTotals: sum(planned),
  };
}

async function getOverview(actor, query = {}) {
  const { coachId } = await assertClientFeature(actor.id, "nutrition");
  const date = parseDate(query.date);
  const [plan, entries] = await Promise.all([loadPlan(pool, actor.id, coachId), listEntries(actor.id, date, date)]);
  return { ...buildDay(date, plan, entries), target: plan?.target || null, comment: plan?.comment || "", hasPlan: Boolean(plan) };
}

async function getDiaryForCoach(actor, clientId, query = {}) {
  const id = await assertCoachOf(actor, clientId);
  const to = parseDate(query.to);
  const from = addCalendarDaysToYmd(to, 1 - DIARY_DAYS);
  const [plan, entries] = await Promise.all([loadPlan(pool, id, actor.id), listEntries(id, from, to)]);
  const days = Array.from({ length: DIARY_DAYS }, (_, i) => {
    const date = addCalendarDaysToYmd(to, -i);
    // До появления плана выполнять было нечего.
    const planForDay = plan && date >= plan.createdDay ? plan : null;
    return buildDay(date, planForDay, entries.filter((e) => e.date === date));
  });
  return { target: plan?.target || null, days };
}

/** Порция: продукт и граммы либо значения вручную. */
async function parseEntry(actor, body) {
  const meal = MEALS.includes(body.mealType) ? body.mealType : null;
  if (!meal) throw httpError(400, "Выберите приём пищи");
  if (body.foodId != null) {
    const foodId = parseId(body.foodId, "Продукт не найден");
    const food = (await loadFoods(pool, actor.id, [foodId])).get(foodId);
    if (!food) throw httpError(404, "Продукт не найден");
    const portionSize = int(body.portionSize, "Вес порции, г", 1, 5000);
    return { meal, foodId, portionSize, name: food.name, ...portion(food, portionSize) };
  }
  return {
    meal,
    foodId: null,
    portionSize: optionalInt(body.portionSize, "Вес порции, г", 1, 5000),
    name: text(body.name, "Название", 200, { required: true }),
    calories: int(body.calories, "Калории", 0, 10000),
    protein: number(body.protein, "Белки", 1000),
    fat: number(body.fat, "Жиры", 1000),
    carbs: number(body.carbs, "Углеводы", 1000),
  };
}

async function addEntry(actor, body = {}) {
  await assertClientFeature(actor.id, "nutrition");
  const date = parseDate(body.date);
  assertNotFuture(date);
  const e = await parseEntry(actor, body);
  const { rows } = await pool.query(
    `INSERT INTO food_entries (user_id, entry_date, meal_type, food_id, portion_size, name, calories, protein, fat, carbs)
     VALUES ($1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *, entry_date::text AS day`,
    [actor.id, date, e.meal, e.foodId, e.portionSize, e.name, e.calories, e.protein, e.fat, e.carbs]
  );
  return mapEntry(rows[0]);
}

async function rescaleEntry(actor, old, body) {
  if (!MEALS.includes(body.mealType)) throw httpError(400, "Выберите приём пищи");
  const portionSize = int(body.portionSize, "Вес порции, г", 1, 5000);
  const foodId = old.food_id != null ? String(old.food_id) : null;
  const food = foodId ? (await loadFoods(pool, actor.id, [foodId])).get(foodId) : null;
  const n = food ? portion(food, portionSize) : portion(old, (portionSize * 100) / old.portion_size);
  return { meal: body.mealType, foodId, portionSize, name: old.name, ...n };
}

async function updateEntry(actor, entryId, body = {}) {
  await assertClientFeature(actor.id, "nutrition");
  const id = parseId(entryId, "Запись не найдена");
  const found = await pool.query("SELECT * FROM food_entries WHERE id = $1 AND user_id = $2", [id, actor.id]);
  const old = found.rows[0];
  if (!old) throw httpError(404, "Запись не найдена");
  // У порции с весом меняются граммы и приём пищи; продукт мог быть удалён, тогда считаем по самой записи.
  const e = old.portion_size ? await rescaleEntry(actor, old, body) : await parseEntry(actor, body);
  const { rows } = await pool.query(
    `UPDATE food_entries SET meal_type = $3, food_id = $4, portion_size = $5, name = $6, calories = $7, protein = $8, fat = $9, carbs = $10
     WHERE id = $1 AND user_id = $2 RETURNING *, entry_date::text AS day`,
    [id, actor.id, e.meal, e.foodId, e.portionSize, e.name, e.calories, e.protein, e.fat, e.carbs]
  );
  return mapEntry(rows[0]);
}

async function removeEntry(actor, entryId) {
  await assertClientFeature(actor.id, "nutrition");
  const { rowCount } = await pool.query("DELETE FROM food_entries WHERE id = $1 AND user_id = $2", [
    parseId(entryId, "Запись не найдена"),
    actor.id,
  ]);
  if (!rowCount) throw httpError(404, "Запись не найдена");
}

/** Отметить или снять «съедено» у пунктов меню за день. */
async function setEaten(actor, body = {}) {
  const { coachId } = await assertClientFeature(actor.id, "nutrition");
  const date = parseDate(body.date);
  assertNotFuture(date);
  const ids = (Array.isArray(body.itemIds) ? body.itemIds : []).map((i) => parseId(i, "Позиция меню не найдена"));
  if (!ids.length) throw httpError(400, "Не выбраны позиции меню");
  if (body.eaten) {
    await pool.query(
      `INSERT INTO food_entries (user_id, entry_date, meal_type, food_id, portion_size, plan_item_id, name, calories, protein, fat, carbs)
       SELECT $1, $2::date, i.meal, i.food_id, i.portion_size, i.id, i.name, i.calories, i.protein, i.fat, i.carbs
       FROM nutrition_plan_items i JOIN nutrition_plans p ON p.id = i.plan_id
       WHERE i.id = ANY($3::bigint[]) AND p.client_id = $1 AND p.coach_id = $4 AND i.weekday = $5
       ORDER BY i.position
       ON CONFLICT (user_id, entry_date, plan_item_id) DO NOTHING`,
      [actor.id, date, ids, coachId, weekdayOf(date)]
    );
  } else {
    await pool.query("DELETE FROM food_entries WHERE user_id = $1 AND entry_date = $2::date AND plan_item_id = ANY($3::bigint[])", [
      actor.id,
      date,
      ids,
    ]);
  }
  return getOverview(actor, { date });
}

module.exports = {
  searchFoods,
  createFood,
  deleteFood,
  getPlanForCoach,
  savePlan,
  getDiaryForCoach,
  getOverview,
  addEntry,
  updateEntry,
  removeEntry,
  setEaten,
};
