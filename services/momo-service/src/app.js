const express = require('express');
const helmet = require('helmet');
const { sequelize } = require('./models');
const { requireInternalAuth } = require('./config/middlewares/requireInternalAuth');
const momoRoutes = require('./routes/momo.routes');

const app = express();

app.use(helmet());
app.use(express.json({ limit: '100kb' }));

// Route de santé publique (pour Docker / monitoring)
app.get('/health', async (req, res) => {
  await sequelize.authenticate();
  return res.status(200).json({
    service: 'momo-service',
    status: 'ok',
    database: 'connected',
  });
});

// Toutes les routes métier exigent la validation interne de la Gateway
app.use('/api/momo', requireInternalAuth, momoRoutes);

// 404 propre (sans wildcard "*" incompatible Express 5)
app.use((req, res) => {
  return res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} introuvable.`,
  });
});

// Gestionnaire global d'erreurs
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'INVALID_JSON',
      message: 'Corps JSON malformé.',
    });
  }
  console.error('[MOMO-ERROR]', err);
  return res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Erreur interne du service Mobile Money.',
  });
});

module.exports = app;