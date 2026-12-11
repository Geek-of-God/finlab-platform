const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const AppError = require('../utils/AppError');

/**
 * Middleware de protection des routes privées.
 * Attend un header HTTP : Authorization: Bearer <accessToken>
 */
async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentification requise (token Bearer manquant).', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Token manquant.', 401, 'UNAUTHORIZED');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtAccessSecret);
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError('Token expiré.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Token invalide.', 401, 'UNAUTHORIZED');
  }

  // Refuse un refresh token si un client essaie de l'utiliser comme access token
  if (payload.type !== 'access' || !payload.sub) {
    throw new AppError('Type de token invalide.', 401, 'UNAUTHORIZED');
  }

  // Vérifie que l'utilisateur existe toujours en base
  const user = await User.findByPk(payload.sub, {
    attributes: ['id', 'fullName', 'email', 'role'],
  });

  if (!user) {
    throw new AppError('Utilisateur associé au token introuvable.', 401, 'UNAUTHORIZED');
  }

  // Attache l'utilisateur authentifié à req pour les contrôleurs suivants
  req.user = user;
  next();
}

module.exports = authenticate;