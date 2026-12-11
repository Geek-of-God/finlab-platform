const express = require('express');
const healthRoutes = require('./routes/health.routes');

const app = express ();

// Limite la taille des payloads JSON pour prévenir les abus mémoire
app.use(express.json({limit: '100kb'}));

// Routes métier et techniques
app.use(healthRoutes);

// Gestion des routes inconnues (sans wildcard "*", conformément à Express 5)

app.use((req, res) => {
    res.status(404).json({
        error: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} introuvable`,
    });
});

// Gestionnaire d'erreurs global (Express 5 capture automatiquement les promesses rejetées)
app.use((err, req, res, next) => {
    console.error('[UNHANDLED_ERROR]', err);
    const status = err.statusCode || 500;
    res.status(status).json({
        error: err.code || 'INTERNAL_SERVER_ERROR',
        message: status === 500 ? 'Une erreur interne est ssurvenue.' : err.message,
    });
});

module.exports = app;