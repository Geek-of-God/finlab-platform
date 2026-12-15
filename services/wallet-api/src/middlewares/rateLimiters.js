const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

/**
 * En environnement de test (Mocha), on saute le rate-limiting par défaut pour ne pas
 * bloquer nos suites de tests... SAUF si le test envoie explicitement le header
 * `x-enable-rate-limit: true` pour tester le blocage 429 !
 */
function shouldSkipRateLimit(req) {
  if (env.nodeEnv === 'test') {
    return req.get('x-enable-rate-limit') !== 'true';
  }
  return false;
}

/**
 * Limiteur global sur toute l'API : protège contre les abus et le scraping.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // Fenêtre glissante de 15 minutes
  limit: 200,               // Max 200 requêtes par IP par fenêtre
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) => req.path === '/health' || shouldSkipRateLimit(req),
  handler: (req, res) => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Trop de requêtes, veuillez réessayer plus tard.',
    });
  },
});

/**
 * Limiteur strict sur l'authentification (/login, /register, /refresh) :
 * freine les attaques par force brute sur les mots de passe.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.nodeEnv === 'test' ? 3 : 20, // Seuil bas en test ciblé, 20 en prod
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: shouldSkipRateLimit,
  handler: (req, res) => {
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.',
    });
  },
});

module.exports = {
  apiLimiter,
  authLimiter,
};