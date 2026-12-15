const { QueryTypes } = require('sequelize');
const { sequelize, Wallet } = require('../models');
const money = require('../utils/money');
const { logAudit } = require('./audit.service');

/**
 * Exécute la réconciliation comptable complète :
 * 1. Vérifie que SUM(tous les CREDIT) === SUM(tous les DEBIT) dans le ledger global.
 * 2. Pour chaque wallet utilisateur, compare `wallet.balance` à `SUM(CREDIT) - SUM(DEBIT)`.
 * 3. Journalise le résultat dans audit_logs et signale toute anomalie.
 */
async function runReconciliation({ triggeredByUserId = null, ipAddress = null } = {}) {
  // Agrège en une seule requête SQL tous les débits et crédits groupés par (wallet_id, direction)
  const aggregatedRows = await sequelize.query(
    `SELECT wallet_id, direction, COALESCE(SUM(amount), 0) AS total
     FROM ledger_entries
     GROUP BY wallet_id, direction`,
    { type: QueryTypes.SELECT }
  );

  let globalTotalDebit = money.toDecimal('0');
  let globalTotalCredit = money.toDecimal('0');

  // Stocke les sommes par walletId : { [walletId]: { debit: Decimal, credit: Decimal } }
  const totalsByWallet = new Map();

  for (const row of aggregatedRows) {
    const rowTotal = money.toDecimal(row.total);

    if (row.direction === 'DEBIT') {
      globalTotalDebit = money.add(globalTotalDebit, rowTotal);
    } else if (row.direction === 'CREDIT') {
      globalTotalCredit = money.add(globalTotalCredit, rowTotal);
    }

    if (row.wallet_id) {
      const current = totalsByWallet.get(row.wallet_id) || {
        debit: money.toDecimal('0'),
        credit: money.toDecimal('0'),
      };

      if (row.direction === 'DEBIT') {
        current.debit = money.add(current.debit, rowTotal);
      } else {
        current.credit = money.add(current.credit, rowTotal);
      }

      totalsByWallet.set(row.wallet_id, current);
    }
  }

  const wallets = await Wallet.findAll({
    attributes: ['id', 'userId', 'balance', 'currency'],
  });

  const discrepancies = [];

  for (const wallet of wallets) {
    const entryTotals = totalsByWallet.get(wallet.id) || {
      debit: money.toDecimal('0'),
      credit: money.toDecimal('0'),
    };

    const ledgerBalance = money.subtract(entryTotals.credit, entryTotals.debit);
    const recordedBalance = money.toDecimal(wallet.balance);

    if (!money.isEqual(recordedBalance, ledgerBalance)) {
      const diff = money.subtract(recordedBalance, ledgerBalance);
      discrepancies.push({
        walletId: wallet.id,
        userId: wallet.userId,
        currency: wallet.currency,
        recordedBalance: money.toDbString(recordedBalance),
        ledgerBalance: money.toDbString(ledgerBalance),
        difference: money.toDbString(diff),
      });
    }
  }

  const ledgerBalanced = money.isEqual(globalTotalCredit, globalTotalDebit);
  const status =
    discrepancies.length === 0 && ledgerBalanced ? 'OK' : 'DISCREPANCY_DETECTED';

  const report = {
    status,
    checkedWallets: wallets.length,
    discrepancyCount: discrepancies.length,
    ledgerBalanced,
    globalTotalDebit: money.toDbString(globalTotalDebit),
    globalTotalCredit: money.toDbString(globalTotalCredit),
    discrepancies,
    checkedAt: new Date().toISOString(),
  };

  if (status !== 'OK') {
    console.error('[RECONCILIATION_ALERT]', JSON.stringify(report));
  }

  await logAudit({
    userId: triggeredByUserId,
    action: 'RECONCILIATION_RUN',
    resourceType: 'Ledger',
    ipAddress,
    metadata: report,
  });

  return report;
}

module.exports = { runReconciliation };