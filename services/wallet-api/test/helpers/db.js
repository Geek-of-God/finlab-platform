const { sequelize } = require('../../src/models');

/**
 * Vide toutes les tables de la base de test dans l'ordre inverse des clés étrangères.
 * On évite TRUNCATE TABLE qui pose un verrou ACCESS EXCLUSIVE bloquant sous forte charge.
 */
async function resetDatabase() {
  await sequelize.transaction(async (t) => {
    await sequelize.query('DELETE FROM audit_logs;', { transaction: t });
    await sequelize.query('DELETE FROM ledger_entries;', { transaction: t });
    await sequelize.query('DELETE FROM transactions;', { transaction: t });
    await sequelize.query('DELETE FROM wallets;', { transaction: t });
    await sequelize.query('DELETE FROM users;', { transaction: t });
  });
}

module.exports = { resetDatabase };