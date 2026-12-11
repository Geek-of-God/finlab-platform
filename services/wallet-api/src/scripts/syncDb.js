// Script manuel pour créer/mettre à jour les tables dans la base de développement.
const { sequelize } = require('../models');
const env = require('../config/env');

async function syncDatabase() {
    try {
        if (env.nodeEnv === 'production') {
            throw new Error('syncDb.js ne doit pas être exécuté en production.');
        } 

        await sequelize.authenticate();
        await sequelize.sync({ alter: true});
        console.log('[DB] Schéma synchronisé avec succès.');
        process.exit(0);
    } catch (error) {
        console.error('[DB_SYNC_ERROR]', error.message)
        process.exit(1);
    }

}

syncDatabase();