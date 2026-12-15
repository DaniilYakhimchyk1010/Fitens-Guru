/**
 * Поиск стоп-слов и контактов в тексте. Чистые функции, без базы.
 *
 * Текст и стоп-слова приводятся к одному виду, поэтому простые уловки не помогают:
 * латинские буквы вместо русских («кaзинo»), цифры вместо букв («казин0»),
 * повторы («казиноооо»), буквы через пробел или точку («к.а.з.и.н.о»).
 *
 * Стоп-слово — целое слово или фраза. «*» в конце слова — любое окончание: «стероид*» найдёт «стероиды».
 */
const LOOKALIKE = {
  a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у", u: "и",
};
const DIGITS = { 0: "о", 3: "з", 4: "ч", 6: "б" };

function foldToken(token) {
  let t = token.toLowerCase().replace(/ё/g, "е");
  if (/\p{L}/u.test(t)) t = t.replace(/[0346]/g, (d) => DIGITS[d]);
  t = t.replace(/[a-z]/g, (ch) => LOOKALIKE[ch] || ch);
  return t.replace(/(.)\1+/gu, "$1");
}

function tokenize(text) {
  const tokens = [];
  for (const m of String(text ?? "").matchAll(/[\p{L}\p{N}]+/gu)) tokens.push({ raw: m[0], folded: foldToken(m[0]) });
  // Три и больше одиночных букв подряд складываем в слово.
  const joined = [];
  let run = [];
  const flush = () => {
    if (run.length >= 3) {
      joined.push({ raw: run.map((t) => t.raw).join(" "), folded: foldToken(run.map((t) => t.raw).join("")) });
    }
    run = [];
  };
  for (const t of tokens) {
    if (/^\p{L}$/u.test(t.raw)) run.push(t);
    else flush();
  }
  flush();
  return { tokens, joined };
}

/** «Гарантир*  Результат*!» → «гарантир* результат*» (так хранится в базе). */
function normalizePhrase(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}*\s]+/gu, " ")
    .split(/\s+/)
    .map((w) => (w.endsWith("*") ? `${w.replace(/\*/g, "")}*` : w.replace(/\*/g, "")))
    .filter((w) => w && w !== "*")
    .join(" ");
}

function compile(phrase) {
  return phrase.split(" ").map((w) => {
    const prefix = w.endsWith("*");
    return { prefix, folded: foldToken(prefix ? w.slice(0, -1) : w) };
  });
}

const fits = (part, token) => (part.prefix ? token.folded.startsWith(part.folded) : token.folded === part.folded);

/** @returns {{ phrase: string, action: string, found: string }[]} */
function findStopWords(text, stopWords) {
  const { tokens, joined } = tokenize(text);
  const hits = [];
  for (const word of stopWords) {
    const parts = compile(word.phrase);
    let found = null;
    for (let i = 0; i + parts.length <= tokens.length && !found; i += 1) {
      if (parts.every((p, k) => fits(p, tokens[i + k]))) {
        found = tokens
          .slice(i, i + parts.length)
          .map((t) => t.raw)
          .join(" ");
      }
    }
    if (!found && parts.length === 1) found = joined.find((t) => fits(parts[0], t))?.raw || null;
    if (found) hits.push({ phrase: word.phrase, action: word.action, found });
  }
  return hits;
}

/** Телефон, почта, ссылка или ник — способ увести общение за пределы сервиса. */
function findContacts(text) {
  const s = String(text ?? "");
  const hits = [];
  const email = s.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
  if (email) hits.push(email[0]);
  const link = s.match(/(?:https?:\/\/|www\.|t\.me\/|wa\.me\/)\S+|\b[a-z0-9-]+\.(?:ru|com|by|org|net|me|io)\b(?:\/\S*)?/i);
  if (link && !email) hits.push(link[0]);
  const nick = s.match(/(?:^|[\s(,:])(@[a-z0-9_.]{4,})/i);
  if (nick) hits.push(nick[1]);
  for (const m of s.matchAll(/(?:\+\s?\d|(?<!\d)(?:8|375|7)(?=[\s\-(]*\d))[\d\s\-()]{7,18}/g)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 13) {
      hits.push(m[0].trim());
      break;
    }
  }
  return hits;
}

module.exports = { normalizePhrase, findStopWords, findContacts };
