const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./config/env');
const AppError = require('./utils/AppError');
const { apiLimiter, authLimiter } = require('./middlewares/rateLimiters');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const walletRoutes = require('./routes/wallet.routes');
const adminRoutes = require('./routes/admin.routes');
const swaggerUi = require('swagger-ui-express');
const openapiSpec = require('./docs/openapi');

const app = express();

// Required behind a reverse proxy (Render, Railway, Nginx) so req.ip
// and express-rate-limit see the client's real IP instead of the proxy IP
app.set('trust proxy', 1);

// 1. HTTP security headers (remove X-Powered-By, add X-Content-Type-Options, etc.)
app.use(helmet());

// 2. Strict CORS: allow only the origins explicitly listed in CORS_ORIGIN
const allowedOrigins = env.corsOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow requests without Origin (Supertest, Postman, curl, server-to-server calls)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origine CORS non autorisée.', 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
  })
);

// 3. Global rate limiting, then a JSON parser limited to 100 KB
app.use('/api', apiLimiter);
app.use(express.json({ limit: '100kb' }));


// Raw OpenAPI documentation (useful for Postman / tests)
app.get('/api/openapi.json', (req, res) => {
  res.status(200).json(openapiSpec);
});

// Swagger UI interface: remove the CSP header only on /api-docs so
// Swagger UI can load scripts/styles while keeping Helmet strict on /api/*
app.use(
  '/api-docs',
  (req, res, next) => {
    res.removeHeader('Content-Security-Policy');
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(openapiSpec)
);



// 4. Routes
app.use(healthRoutes);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/admin', adminRoutes);

// 5. 404 middleware
app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} introuvable`,
  });
});

// 6. Global error handler
app.use((err, req, res, next) => {
  // Malformed JSON body sent by a client
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'Le corps JSON de la requête est invalide.',
    });
  }

  // Unexpected SQL uniqueness conflict (e.g. two simultaneous registrations with the same email)
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      error: 'CONFLICT',
      message: 'Une ressource avec ces informations existe déjà.',
    });
  }

  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error('[UNHANDLED_ERROR]', err);
  }

  return res.status(status).json({
    error: err.code || 'INTERNAL_SERVER_ERROR',
    message: status === 500 ? 'Une erreur interne est survenue.' : err.message,
  });
});

module.exports = app;