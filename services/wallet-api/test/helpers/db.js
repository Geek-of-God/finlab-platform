const { sequelize } = require('../../src/models');

/**
 Vide toutes les tables de la base de test entre chaque test
 */
async function resetDatabase() {
  await sequelize.query(
    'TRUNCATE TABLE audit_logs, ledger_entries, transactions, wallets, users RESTART IDENTITY CASCADE;'
  );
}

module.exports = { resetDatabase };