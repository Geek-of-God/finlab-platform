const { LedgerEntry } = require('../models');

/**
 * Enregistre les 2 écritures comptables (DEBIT + CREDIT) d'un dépôt.
 * L'argent arrive de l'extérieur (compte technique SYSTEM_FLOAT débité)
 * vers le wallet du client (USER_WALLET crédité).
 */
async function recordDepositEntries({
  transactionId,
  walletId,
  amountDb,
  balanceAfter,
  transaction,
}) {
  return LedgerEntry.bulkCreate(
    [
      {
        transactionId,
        walletId: null,
        accountCode: 'SYSTEM_FLOAT',
        direction: 'DEBIT',
        amount: amountDb,
        balanceAfter: null,
      },
      {
        transactionId,
        walletId,
        accountCode: 'USER_WALLET',
        direction: 'CREDIT',
        amount: amountDb,
        balanceAfter,
      },
    ],
    { transaction }
  );
}

/**
 * Enregistre les 2 écritures comptables d'un retrait.
 * Le wallet client est débité et le compte technique SYSTEM_FLOAT est crédité.
 */
async function recordWithdrawEntries({
  transactionId,
  walletId,
  amountDb,
  balanceAfter,
  transaction,
}) {
  return LedgerEntry.bulkCreate(
    [
      {
        transactionId,
        walletId,
        accountCode: 'USER_WALLET',
        direction: 'DEBIT',
        amount: amountDb,
        balanceAfter,
      },
      {
        transactionId,
        walletId: null,
        accountCode: 'SYSTEM_FLOAT',
        direction: 'CREDIT',
        amount: amountDb,
        balanceAfter: null,
      },
    ],
    { transaction }
  );
}

/**
 * Enregistre les 2 écritures comptables d'un transfert entre deux clients.
 * L'expéditeur est débité et le destinataire est crédité du même montant exact.
 */
async function recordTransferEntries({
  transactionId,
  sourceWalletId,
  destinationWalletId,
  amountDb,
  sourceBalanceAfter,
  destinationBalanceAfter,
  transaction,
}) {
  return LedgerEntry.bulkCreate(
    [
      {
        transactionId,
        walletId: sourceWalletId,
        accountCode: 'USER_WALLET',
        direction: 'DEBIT',
        amount: amountDb,
        balanceAfter: sourceBalanceAfter,
      },
      {
        transactionId,
        walletId: destinationWalletId,
        accountCode: 'USER_WALLET',
        direction: 'CREDIT',
        amount: amountDb,
        balanceAfter: destinationBalanceAfter,
      },
    ],
    { transaction }
  );
}

module.exports = {
  recordDepositEntries,
  recordWithdrawEntries,
  recordTransferEntries,
};