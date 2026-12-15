// Script CLI exécutable manuellement ou depuis un cron système : npm run reconcile
const { sequelize } = require('../models');
const { runReconciliation } = require('../services/reconciliation.service');

async function main() {
  try {
    await sequelize.authenticate();
    const report = await runReconciliation();
    console.log(JSON.stringify(report, null, 2));
    await sequelize.close();
    process.exit(report.status === 'OK' ? 0 : 2);
  } catch (error) {
    console.error('[RECONCILE_CLI_ERROR]', error.message);
    process.exit(1);
  }
}

main();