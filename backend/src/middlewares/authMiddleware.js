const authRepository = require("../repositories/authRepository");

/**
 * Сверяет сессию с базой на каждом запросе: смена роли, отключение и удаление пользователя
 * действуют сразу, а не после повторного входа.
 */
async function refreshSessionUser(req, _res, next) {
  if (req.session?.userId) {
    const access = await authRepository.getAccess(req.session.userId);
    if (access?.is_active) {
      req.session.roles = access.roles;
    } else {
      delete req.session.userId;
      delete req.session.roles;
    }
  }
  next();
}

function authenticate(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ message: "Войдите в аккаунт" });
  }

  req.user = {
    id: req.session.userId,
    roles: req.session.roles || [],
  };
  return next();
}

function requireRole(allowedRoles) {
  return (req, res, next) => {
    const sessionRoles = req.session?.roles || [];
    const hasRole = sessionRoles.some((role) => allowedRoles.includes(role));

    if (!hasRole) {
      return res.status(403).json({ message: "Нет доступа" });
    }

    return next();
  };
}

module.exports = {
  refreshSessionUser,
  authenticate,
  requireRole,
};
