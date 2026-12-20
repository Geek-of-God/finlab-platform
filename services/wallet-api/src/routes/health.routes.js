const express = require('express');
const { sequelize } = require('../config/database');

const router = express.Router();

// Health probe: verifies that the API responds and PostgreSQL is reachable
router.get('/', (req, res) => {
  res.status(200).json({
    service: 'finlab-wallet-api',
    status: 'ok',
    health: '/health',
    docs: '/api-docs',
  });
});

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
        // Internal log only: never expose the database URL or stack to the client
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