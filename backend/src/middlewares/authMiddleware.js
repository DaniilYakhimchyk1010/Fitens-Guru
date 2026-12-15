function authenticate(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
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
      return res.status(403).json({ message: "Forbidden" });
    }

    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
