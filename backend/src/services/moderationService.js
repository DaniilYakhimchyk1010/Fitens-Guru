const pool = require("../db/pool");
const { normalizePhrase, findStopWords, findContacts } = require("../utils/stopWords");

/**
 * Автоматическая модерация текстов: карточки тренеров, тарифы, отзывы, тренировки клиентов.
 * Итог проверки:
 *   ok     — публикуем сразу;
 *   review — решает администратор (сомнительное слово или контакты);
 *   block  — не публикуем (запрещённое слово).
 */
const ACTIONS = ["block", "review"];
const MAX_IMPORT = 200;

function httpError(statusCode, message, extra = {}) {
  return Object.assign(new Error(message), { statusCode }, extra);
}

function parseId(value) {
  if (!/^\d{1,18}$/.test(String(value))) throw httpError(400, "Некорректный идентификатор");
  return String(value);
}

// ——— Настройки и стоп-слова ———

async function getSettings() {
  const { rows } = await pool.query("SELECT auto_approve, check_contacts FROM moderation_settings WHERE id = 1");
  return { autoApprove: rows[0]?.auto_approve ?? true, checkContacts: rows[0]?.check_contacts ?? true };
}

async function updateSettings(body = {}) {
  const current = await getSettings();
  const next = {
    autoApprove: typeof body.autoApprove === "boolean" ? body.autoApprove : current.autoApprove,
    checkContacts: typeof body.checkContacts === "boolean" ? body.checkContacts : current.checkContacts,
  };
  await pool.query(
    `INSERT INTO moderation_settings (id, auto_approve, check_contacts, updated_at) VALUES (1, $1, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET auto_approve = $1, check_contacts = $2, updated_at = NOW()`,
    [next.autoApprove, next.checkContacts]
  );
  return next;
}

async function listStopWords() {
  const { rows } = await pool.query("SELECT id, phrase, action FROM stop_words ORDER BY phrase");
  return rows.map((r) => ({ id: Number(r.id), phrase: r.phrase, action: r.action }));
}

function parseAction(value) {
  if (!ACTIONS.includes(value)) throw httpError(400, "Действие: block или review");
  return value;
}

/** Добавляет одно или несколько слов (через запятую или с новой строки). Повтор меняет действие. */
async function addStopWords(body = {}) {
  const action = parseAction(body.action ?? "block");
  const phrases = [...new Set(String(body.phrases ?? "").split(/[\n,;]+/).map(normalizePhrase).filter(Boolean))];
  if (!phrases.length) throw httpError(400, "Введите слово или фразу");
  if (phrases.length > MAX_IMPORT) throw httpError(400, `За один раз — не больше ${MAX_IMPORT} слов`);
  for (const p of phrases) {
    if (p.length > 100) throw httpError(400, `Слишком длинная фраза: «${p.slice(0, 40)}…»`);
    if (p.length < 2) throw httpError(400, "Слово — от 2 букв");
    const short = p.split(" ").find((w) => w.endsWith("*") && w.length < 4);
    if (short) throw httpError(400, `«${short}» заденет обычные слова: перед * нужно от 3 букв`);
  }
  await pool.query(
    `INSERT INTO stop_words (phrase, action) SELECT UNNEST($1::text[]), $2
     ON CONFLICT (phrase) DO UPDATE SET action = EXCLUDED.action`,
    [phrases, action]
  );
  return listStopWords();
}

async function updateStopWord(id, body = {}) {
  const { rowCount } = await pool.query("UPDATE stop_words SET action = $2 WHERE id = $1", [
    parseId(id),
    parseAction(body.action),
  ]);
  if (!rowCount) throw httpError(404, "Слово не найдено");
  return listStopWords();
}

async function deleteStopWord(id) {
  const { rowCount } = await pool.query("DELETE FROM stop_words WHERE id = $1", [parseId(id)]);
  if (!rowCount) throw httpError(404, "Слово не найдено");
  return listStopWords();
}

// ——— Проверка ———

/** «О себе: «казино», контакты «+375…»; Город: …» */
function describe(hits) {
  const byField = new Map();
  for (const h of hits) {
    if (!byField.has(h.field)) byField.set(h.field, []);
    byField.get(h.field).push(`${h.kind === "contact" ? "контакты " : ""}«${h.found}»`);
  }
  return [...byField.entries()].map(([field, list]) => `${field}: ${list.join(", ")}`).join("; ");
}

/** @param {Record<string, string|null|undefined>} texts подпись поля → текст */
async function checkTexts(texts) {
  const [words, settings] = await Promise.all([listStopWords(), getSettings()]);
  const hits = [];
  for (const [field, text] of Object.entries(texts)) {
    if (!text) continue;
    for (const h of findStopWords(text, words)) hits.push({ field, found: h.found, action: h.action, kind: "word" });
    if (settings.checkContacts) {
      for (const found of findContacts(text)) hits.push({ field, found, action: "review", kind: "contact" });
    }
  }
  const verdict = hits.some((h) => h.action === "block") ? "block" : hits.length ? "review" : "ok";
  return { verdict, hits, reason: describe(hits), settings };
}

/**
 * Не пропускает запрещённые слова. strict — не пропускает и сомнительное:
 * для текстов, у которых нет очереди на проверку (тарифы, ответы на отзывы).
 */
async function assertClean(texts, { strict = false } = {}) {
  const result = await checkTexts(texts);
  const bad = result.hits.filter((h) => strict || h.action === "block");
  if (bad.length) throw httpError(400, `Так опубликовать нельзя. Уберите: ${describe(bad)}`);
  return result;
}

// ——— Журнал ———

async function logEvent({ entity, entityId, userId, title, decision, reason }) {
  try {
    await pool.query(
      `INSERT INTO moderation_events (entity, entity_id, user_id, title, decision, reason)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        entity,
        String(entityId),
        userId != null ? String(userId) : null,
        String(title || "").slice(0, 200),
        decision,
        reason || null,
      ]
    );
  } catch (error) {
    console.error("[moderation] журнал:", error.message);
  }
}

async function listEvents() {
  const { rows } = await pool.query(
    `SELECT e.id, e.entity, e.title, e.decision, e.reason, e.created_at, u.first_name, u.last_name, u.email
     FROM moderation_events e LEFT JOIN users u ON u.id = e.user_id
     ORDER BY e.created_at DESC, e.id DESC LIMIT 100`
  );
  return rows.map((r) => ({
    id: Number(r.id),
    entity: r.entity,
    title: r.title,
    decision: r.decision,
    reason: r.reason || "",
    author: [r.first_name, r.last_name].filter(Boolean).join(" ") || r.email || "",
    createdAt: r.created_at,
  }));
}

module.exports = {
  getSettings,
  updateSettings,
  listStopWords,
  addStopWords,
  updateStopWord,
  deleteStopWord,
  checkTexts,
  assertClean,
  logEvent,
  listEvents,
};
