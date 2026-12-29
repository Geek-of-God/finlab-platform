const { LedgerEntry } = require('../models');

/**
 * Records the 2 accounting entries (DEBIT + CREDIT) for a deposit.
 * Money comes from outside (the SYSTEM_FLOAT technical account is debited)
 * and goes to the customer's wallet (USER_WALLET is credited).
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
 * Records the 2 accounting entries for a withdrawal.
 * The customer's wallet is debited and the SYSTEM_FLOAT technical account is credited.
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
 * Records the 2 accounting entries for a transfer between two customers.
 * The sender is debited and the recipient is credited with the exact same amount.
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