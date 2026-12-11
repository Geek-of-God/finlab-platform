const express = require('express');
const { sequelize } = require('../config/database');

const router = express.Router();

// Sonde de santé : prouve que l'API répond ET que PostgreSQL est joignable
router.get('/health', async (req, res) => {
    try{
        await sequelize.authenticate();
        return res.status(200).json({
            status: 'ok' ,
            service: 'wallet-api' ,
            database: 'connected' ,
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        // Log interne uniquement : ne jamais fuiter l'URL de BDD ou la stack au client
        console.error('[HEALTHCHECK_ERROR]', error.message);
        return res.status(503).json({
            status: 'error' ,
            service: 'wallet-api',
            database: 'disconnected' ,
            timestamp: new Date().toISOString(),
        });
    }
});

module.exports = router;