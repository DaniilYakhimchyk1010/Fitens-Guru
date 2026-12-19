const crypto = require("crypto");
const env = require("../config/env");
const httpError = require("../utils/httpError");

/**
 * Провайдеры оплаты агрегатора.
 *
 * mock — встроенная учебная касса: деньги не списываются, исход оплаты (успех / отказ банка)
 * выбирает пользователь на экране кассы. Бесплатно и без внешних сервисов — подходит для
 * демонстрации дипломного проекта. Чтобы подключить настоящий эквайринг, добавляется провайдер
 * с тем же интерфейсом createCheckout(), а зачисление идёт из его webhook через тот же
 * coachListingRepository.settleListingPayment().
 */

/** Учебная касса включена вне production; в production — только явно через MOCK_PAYMENTS=1. */
function isMockEnabled() {
  const flag = String(process.env.MOCK_PAYMENTS || "").trim();
  if (flag === "1") return true;
  if (flag === "0") return false;
  return env.nodeEnv !== "production";
}

const mockProvider = {
  code: "mock",
  /** Токен счёта: по нему открывается касса. 192 бита случайности — не угадать и не перебрать. */
  createCheckout() {
    return { providerPaymentId: crypto.randomBytes(24).toString("hex") };
  },
};

/** Сколько минут неоплаченный счёт учебной кассы остаётся действительным. */
const MOCK_CHECKOUT_TTL_MINUTES = 30;

function getActiveProvider() {
  if (isMockEnabled()) return mockProvider;
  throw httpError(503, "Оплата временно недоступна: платёжный провайдер не подключён");
}

module.exports = { isMockEnabled, getActiveProvider, MOCK_CHECKOUT_TTL_MINUTES };
