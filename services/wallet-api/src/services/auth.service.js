const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sequelize, User, Wallet } = require('../models');
const AppError = require('../utils/AppError');
const { logAudit } = require('./audit.service');

/**
 * SHA-256 hash used to store a refresh token in the database.
 * WHY SHA-256 instead of bcrypt for a JWT?
 * bcrypt truncates every string beyond 72 bytes. Since a JWT is much longer
 * and shares a common prefix (header.payload), bcrypt could produce collisions.
 * A JWT already has strong cryptographic entropy, so SHA-256 is suitable and safe.
 */
function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generates an (accessToken, refreshToken) pair with an explicit `type` claim
 * to prevent a refresh token from being accepted instead of an access token.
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
      // Unique jti (JWT ID) ensures that two refresh tokens created in the same second differ
      jti: crypto.randomUUID(),
    },
    env.jwtRefreshSecret,
    { expiresIn: env.jwtRefreshExpiresIn }
  );

  return { accessToken, refreshToken };
}

/**
 * Formats the public user response without exposing passwordHash or refreshTokenHash.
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

  // Atomic SQL transaction: if wallet or audit creation fails,
  // the user is not left partially created.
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

  // Always verify the password with a generic error message
  // to prevent attackers from determining whether the email exists (anti-enumeration)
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

  // Detect reuse of an old refresh token: if someone replayed a rotated token,
  // immediately revoke the entire session for security.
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

  // Rotation: issue a new pair and make the old refresh token unusable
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