const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sequelize, User, Wallet } = require('../models');
const AppError = require('../utils/AppError');
const { logAudit } = require('./audit.service');

/**
 * Empreinte SHA-256 pour stocker un refresh token en base.
 * POURQUOI SHA-256 et pas bcrypt pour un JWT ?
 * Bcrypt tronque toute chaîne au-delà de 72 octets ! Comme un JWT dépasse largement
 * 72 octets et partage le même début (header.payload), bcrypt produirait des collisions.
 * Un JWT ayant déjà une forte entropie cryptographique, SHA-256 est idéal et sûr.
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Génère la paire (accessToken, refreshToken) avec un claim `type` explicite
 * pour empêcher qu'un refreshToken soit accepté à la place d'un accessToken.
 */
function generateTokens(user) {
  const accessToken = jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessExpiresIn }
  );

  const refreshToken = jwt.sign(
    {
      sub: user.id,
      type: 'refresh',
      // jti (JWT ID) unique garantit que deux refresh tokens créés dans la même seconde diffèrent
      jti: crypto.randomUUID(),
    },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );

  return { accessToken, refreshToken };
}

/**
 * Formate la réponse publique utilisateur sans jamais exposer passwordHash ni refreshTokenHash.
 */
function sanitizeUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function sanitizeWallet(wallet) {
  return {
    id: wallet.id,
    currency: wallet.currency,
    balance: wallet.balance,
    status: wallet.status,
  };
}

async function register({ fullName, email, password, ipAddress }) {
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    throw new AppError('Un compte existe déjà avec cet email.', 409, 'EMAIL_ALREADY_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);

  // Transaction SQL atomique : si la création du wallet ou de l'audit échoue,
  // l'utilisateur n'est pas créé à moitié.
  return sequelize.transaction(async (t) => {
    const user = await User.create(
      {
        fullName,
        email,
        passwordHash,
      },
      { transaction: t }
    );

    const wallet = await Wallet.create(
      {
        userId: user.id,
        currency: 'XOF',
        balance: '0.0000',
      },
      { transaction: t }
    );

    const tokens = generateTokens(user);
    user.refreshTokenHash = hashToken(tokens.refreshToken);
    await user.save({ transaction: t });

    await logAudit({
      userId: user.id,
      action: 'AUTH_REGISTER',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress,
      transaction: t,
    });

    return {
      user: sanitizeUser(user),
      wallet: sanitizeWallet(wallet),
      ...tokens,
    };
  });
}

async function login({ email, password, ipAddress }) {
  const user = await User.findOne({
    where: { email },
    include: [{ model: Wallet, as: 'wallet' }],
  });

  // Vérifie toujours le mot de passe avec un message d'erreur générique
  // pour ne pas révéler à un attaquant si l'email existe en base (anti-énumération)
  if (!user) {
    await logAudit({
      action: 'AUTH_LOGIN_FAILED',
      ipAddress,
      metadata: { reason: 'unknown_email', email },
    });
    throw new AppError('Email ou mot de passe incorrect.', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    await logAudit({
      userId: user.id,
      action: 'AUTH_LOGIN_FAILED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress,
      metadata: { reason: 'wrong_password' },
    });
    throw new AppError('Email ou mot de passe incorrect.', 401, 'INVALID_CREDENTIALS');
  }

  const tokens = generateTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  await user.save();

  await logAudit({
    userId: user.id,
    action: 'AUTH_LOGIN_SUCCESS',
    resourceType: 'User',
    resourceId: user.id,
    ipAddress,
  });

  return {
    user: sanitizeUser(user),
    wallet: user.wallet ? sanitizeWallet(user.wallet) : null,
    ...tokens,
  };
}

async function refresh({ refreshToken, ipAddress }) {
  if (!refreshToken || typeof refreshToken !== 'string') {
    throw new AppError('Refresh token requis.', 400, 'VALIDATION_ERROR');
  }

  let payload;
  try {
    payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
  } catch (error) {
    throw new AppError('Refresh token invalide ou expiré.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (payload.type !== 'refresh' || !payload.sub) {
    throw new AppError('Type de token invalide.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findByPk(payload.sub);
  if (!user || !user.refreshTokenHash) {
    throw new AppError('Session révoquée ou expirée.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const incomingHash = hashToken(refreshToken);

  // Détection de réutilisation d'un ancien refresh token : si quelqu'un rejoue un token déjà tourné,
  // on révoque immédiatement toute la session par sécurité.
  if (incomingHash !== user.refreshTokenHash) {
    user.refreshTokenHash = null;
    await user.save();

    await logAudit({
      userId: user.id,
      action: 'AUTH_REFRESH_REUSE_DETECTED',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress,
    });

    throw new AppError('Refresh token révoqué (réutilisation détectée).', 401, 'INVALID_REFRESH_TOKEN');
  }

  // Rotation : on émet une nouvelle paire et l'ancien refresh token devient inutilisable
  const tokens = generateTokens(user);
  user.refreshTokenHash = hashToken(tokens.refreshToken);
  await user.save();

  return tokens;
}

async function logout({ userId, ipAddress }) {
  const user = await User.findByPk(userId);
  if (user) {
    user.refreshTokenHash = null;
    await user.save();

    await logAudit({
      userId: user.id,
      action: 'AUTH_LOGOUT',
      resourceType: 'User',
      resourceId: user.id,
      ipAddress,
    });
  }
}

async function getProfile(userId) {
  const user = await User.findByPk(userId, {
    include: [{ model: Wallet, as: 'wallet' }],
  });

  if (!user) {
    throw new AppError('Utilisateur introuvable.', 404, 'USER_NOT_FOUND');
  }

  return {
    user: sanitizeUser(user),
    wallet: user.wallet ? sanitizeWallet(user.wallet) : null,
  };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  getProfile,
};