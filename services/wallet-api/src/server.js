const app = require('./app')
const env = require('./config/env');
const { sequelize } = require('./config/database');

let server ;

async function startServer() {
    try{
        // Refuse de démarrer l'API si PostgreSQL est indisponible (fail-fast)
        await sequelize.authenticate();
        console.log('[DB] Connexion PostgreSQL établie.');

        server = app.listen(env.port, () => {
            console.log(`[API] wallet-api prête sur http://localhost:${env.port} (${env.nodeEnv})`)
        });
    } catch (error) {
        console.error(['[STARTUP_ERROR] Impossible de démarrer wallet-api :', error.message]);
        process.exit(1);
    }
}

// Fermeture propre : termine les requêtes HTTP en cours puis ferme le pool SQL
async function shutdown(final) {
    console.log(`\n[SHUTDOWN] Signal ${signal} reçu, arrêt propre...`)
    if (server) {
        await new Promise((resolve) => server.close(resolve));
    }
    await sequelize.close();
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();

