const AppError = require('../utils/AppError');

/**
 * Role-based authorization middleware (simple RBAC).
 * Must be used AFTER the `authenticate` middleware.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      throw new AppError(
        'Accès refusé : privilèges insuffisants.',
        403,
        'FORBIDDEN'
      );
    }
    next();
  };
}

module.exports = requireRole;