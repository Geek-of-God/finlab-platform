const { sequelize } = require('../../src/models');

/**
 * Clears all test database tables in reverse foreign-key dependency order.
 * TRUNCATE TABLE is avoided because it acquires an ACCESS EXCLUSIVE lock that blocks under heavy load.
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