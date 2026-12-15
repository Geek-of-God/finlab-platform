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

// Indispensable derrière un reverse proxy (Render, Railway, Nginx) pour que req.ip
// et express-rate-limit voient la vraie IP du client et non celle du proxy
app.set('trust proxy', 1);

// 1. En-têtes de sécurité HTTP (supprime X-Powered-By, ajoute X-Content-Type-Options, etc.)
app.use(helmet());

// 2. CORS strict : n'autorise que les origines explicitement listées dans CORS_ORIGIN
const allowedOrigins = env.corsOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Autorise les appels sans Origin (Supertest, Postman, curl, appels serveur-à-serveur)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError('Origine CORS non autorisée.', 403, 'CORS_FORBIDDEN'));
    },
    credentials: true,
  })
);

// 3. Limitation de débit globale puis parseur JSON borné à 100 ko
app.use('/api', apiLimiter);
app.use(express.json({ limit: '100kb' }));


// Documentation OpenAPI brute (utile pour Postman / tests)
app.get('/api/openapi.json', (req, res) => {
  res.status(200).json(openapiSpec);
});

// Interface Swagger UI : on retire uniquement le header CSP sur /api-docs pour que
// Swagger UI puisse charger ses scripts/styles tout en gardant Helmet strict sur /api/*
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

// 5. Middleware 404
app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} introuvable`,
  });
});

// 6. Gestionnaire d'erreurs global
app.use((err, req, res, next) => {
  // Corps JSON malformé envoyé par un client
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'Le corps JSON de la requête est invalide.',
    });
  }

  // Conflit d'unicité SQL imprévu (ex: deux inscriptions simultanées avec le même email)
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