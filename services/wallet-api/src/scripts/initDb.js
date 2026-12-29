// Safe script for initializing missing tables during a first cloud deployment
// (e.g. Render). Unlike sync({ force: true }) or sync({ alter: true }),
// sync() only creates tables that do not exist yet and deletes nothing.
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