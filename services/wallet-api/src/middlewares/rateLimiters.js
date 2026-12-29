const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

/**
 * In a test environment (Mocha), skip the default rate limiting to avoid
 * blocking the test suites... UNLESS the test explicitly sends the
 * `x-enable-rate-limit: true` header to test the 429 response!
 */
function shouldSkipRateLimit(req) {
  if (env.nodeEnv === 'test') {
    return req.get('x-enable-rate-limit') !== 'true';
  }
  return false;
}

/**
 * Global limiter for the entire API: protects against abuse and scraping.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15-minute sliding window
  limit: 200,               // Maximum of 200 requests per IP per window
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
 * Strict authentication limiter (/login, /register, /refresh):
 * slows down brute-force password attacks.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.nodeEnv === 'test' ? 3 : 20, // Low threshold for targeted tests, 20 in production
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