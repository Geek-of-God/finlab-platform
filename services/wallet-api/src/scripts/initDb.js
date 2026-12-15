// Script sûr pour initialiser les tables manquantes lors d'un premier déploiement Cloud
// (ex: Render). Contrairement à sync({ force: true }) ou sync({ alter: true }),
// sync() seul crée uniquement les tables qui n'existent pas encore, sans rien supprimer.
const { sequelize } = require('../models');

async function initDatabase() {
  try {
    await sequelize.authenticate();
    await sequelize.sync();
    console.log('[DB] Tables vérifiées/créées avec succès.');
    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('[DB_INIT_ERROR]', error.message);
    process.exit(1);
  }
}

initDatabase();