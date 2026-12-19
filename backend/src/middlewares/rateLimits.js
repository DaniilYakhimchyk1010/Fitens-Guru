const { rateLimit } = require("express-rate-limit");

/** Считаются только неудачные попытки. Счётчики в памяти: после перезапуска сервера начинаются заново. */
const base = {
  windowMs: 15 * 60 * 1000,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Слишком много неудачных попыток. Попробуйте через 15 минут" },
};
const byIp = { ...base, limit: 50 };
const byIpAndEmail = {
  ...base,
  limit: 10,
  keyGenerator: (req) => `${req.ip}|${String(req.body?.email ?? "").trim().toLowerCase()}`,
};

const loginLimits = [rateLimit(byIp), rateLimit(byIpAndEmail)];

/** Подбор текущего пароля в настройках. */
const currentPasswordLimit = rateLimit({
  ...base,
  limit: 10,
  skip: (req) => !req.body?.currentPassword,
  keyGenerator: (req) => `user:${req.user.id}`,
});

module.exports = { loginLimits, currentPasswordLimit };
