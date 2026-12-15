const express = require('express');
const healthRoutes = require('./routes/health.routes');
const authRoutes = require('./routes/auth.routes');
const walletRoutes = require('./routes/wallet.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();

app.use(express.json({ limit: '100kb' }));

// Routes
app.use(healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/admin', adminRoutes);

// 404 middleware
app.use((req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} introuvable`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  const status = err.statusCode || 500;
  if (status >= 500) {
    console.error('[UNHANDLED_ERROR]', err);
  }

  res.status(status).json({
    error: err.code || 'INTERNAL_SERVER_ERROR',
    message: status === 500 ? 'Une erreur interne est survenue.' : err.message,
  });
});

module.exports = app;