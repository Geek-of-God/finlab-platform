const crypto = require('crypto');
const { env } = require('../env');

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireInternalAuth(req, res, next) {
  const incomingSecret = req.headers['x-internal-secret'];
  const userId = req.headers['x-user-id'];

  if (!safeCompare(incomingSecret, env.internalServiceSecret)) {
    return res.status(403).json({
      error: 'FORBIDDEN_INTERNAL_CALL',
      message: 'Appel interne non autorisé.',
    });
  }

  if (!userId || !String(userId).trim()) {
    return res.status(401).json({
      error: 'MISSING_USER_CONTEXT',
      message: 'Identifiant utilisateur manquant.',
    });
  }

  req.user = { id: String(userId).trim() };
  return next();
}

module.exports = { requireInternalAuth };