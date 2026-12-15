const AppError = require('../utils/AppError');

/**
 * Middleware d'autorisation par rôle (RBAC simple).
 * Doit être utilisé APRÈS le middleware `authenticate`.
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