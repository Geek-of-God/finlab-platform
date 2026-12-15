const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const AppError = require('../utils/AppError');

/**
 * Authentication middleware for private routes.
 * Expects an HTTP Authorization header: Authorization: Bearer <accessToken>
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

  // Reject a refresh token if a client tries to use it as an access token
  if (payload.type !== 'access' || !payload.sub) {
    throw new AppError('Type de token invalide.', 401, 'UNAUTHORIZED');
  }

  // Verify that the user still exists in the database
  const user = await User.findByPk(payload.sub, {
    attributes: ['id', 'fullName', 'email', 'role'],
  });

  if (!user) {
    throw new AppError('Utilisateur associé au token introuvable.', 401, 'UNAUTHORIZED');
  }

  // Attach the authenticated user to req for downstream controllers
  req.user = user;
  next();
}

module.exports = authenticate;