const { PrismaClient, Prisma } = require("@prisma/client");
const env = require("../config/env");

/**
 * Единый экземпляр Prisma Client на процесс.
 * Строка подключения берётся из DATABASE_URL, а если её нет — собирается
 * из тех же DB_* переменных, что использует pg-пул (одна конфигурация на оба клиента).
 */
const prisma = new PrismaClient({
  datasources: { db: { url: env.databaseUrl } },
  // Ошибки запросов не логируем здесь: они пробрасываются и логируются errorHandler-ом.
  log: ["warn"],
});

/** id из запроса/сервиса → BigInt для Prisma. Некорректное значение → 400, а не 500. */
function toId(value) {
  if (typeof value === "bigint") return value;
  const raw = String(value ?? "").trim();
  if (!/^\d+$/.test(raw)) {
    const error = new Error("Некорректный идентификатор");
    error.statusCode = 400;
    throw error;
  }
  return BigInt(raw);
}

/** 'YYYY-MM-DD' | Date | null → Date (полночь UTC) для колонок типа DATE. */
function toDbDate(value) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  if (value instanceof Date) {
    return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  }
  const iso = String(value).trim().slice(0, 10);
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    const error = new Error("Некорректная дата, ожидается ГГГГ-ММ-ДД");
    error.statusCode = 400;
    throw error;
  }
  return date;
}

/**
 * Приводит результат Prisma к форме, которую раньше возвращал pg,
 * чтобы сервисы и фронтенд не заметили смены слоя доступа к данным:
 *  - BigInt  → строка (pg отдаёт BIGINT строкой);
 *  - Decimal → строка с фиксированной точностью, как NUMERIC(p, s) у pg ('180.00');
 *    все NUMERIC-колонки, читаемые через Prisma, имеют scale 2 (иначе передать decimalScale);
 *  - DATE-колонки (перечислены в dateOnlyKeys) → Date на локальную полночь, как у pg.
 */
function toPgRow(row, dateOnlyKeys = [], decimalScale = 2) {
  if (row == null) return null;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === "bigint") {
      out[key] = value.toString();
    } else if (Prisma.Decimal.isDecimal(value)) {
      out[key] = value.toFixed(decimalScale);
    } else if (value instanceof Date && dateOnlyKeys.includes(key)) {
      out[key] = new Date(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
    } else {
      out[key] = value;
    }
  }
  return out;
}

module.exports = { prisma, Prisma, toId, toDbDate, toPgRow };
