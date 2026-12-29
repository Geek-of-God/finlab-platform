const cron = require('node-cron');
const env = require('../config/env');
const { runReconciliation } = require('../services/reconciliation.service');

/**
 * Starts the scheduled reconciliation task.
 * Returns the task object so it can be stopped cleanly during server shutdown.
 */
function startReconciliationJob() {
  if (!cron.validate(env.reconciliationCron)) {
    throw new Error(`Expression cron invalide : ${env.reconciliationCron}`);
  }

  console.log(`[CRON] Réconciliation planifiée avec le planning : "${env.reconciliationCron}"`);

  const task = cron.schedule(env.reconciliationCron, async () => {
    try {
      const report = await runReconciliation();
      console.log(
        `[CRON] Réconciliation terminée : status=${report.status}, wallets=${report.checkedWallets}, écarts=${report.discrepancyCount}`
      );
    } catch (error) {
      console.error('[CRON_RECONCILIATION_ERROR]', error.message);
    }
  });

  return task;
}

module.exports = { startReconciliationJob };