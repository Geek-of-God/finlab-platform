const app = require('./app');
const env = require('./config/env');
const { sequelize } = require('./config/database');
const { startReconciliationJob } = require('./jobs/reconciliation.job');

let server;
let reconciliationTask;

async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('[DB] Connexion PostgreSQL établie.');

    reconciliationTask = startReconciliationJob();

    server = app.listen(env.port, () => {
      console.log(`[API] wallet-api prête sur http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('[STARTUP_ERROR] Impossible de démarrer wallet-api :', error.message);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`\n[SHUTDOWN] Signal ${signal} reçu, arrêt propre...`);

  if (reconciliationTask) {
    reconciliationTask.stop();
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await sequelize.close();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();