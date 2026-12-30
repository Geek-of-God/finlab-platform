const app = require('./app');
const { env } = require('./config/env');
const { sequelize } = require('./models');

async function start() {
  await sequelize.authenticate();
  await sequelize.sync();

  const server = app.listen(env.port, () => {
    console.log(`[MOMO] momo-service prêt sur http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[MOMO] Signal ${signal} reçu, arrêt propre...`);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('[MOMO-STARTUP-ERROR]', err);
  process.exit(1);
});