const crypto = require('node:crypto');
const { Op } = require('sequelize');
const { sequelize, User, Wallet, Transaction, LedgerEntry } = require('../models');
const money = require('../utils/money');
const AppError = require('../utils/AppError');
const { logAudit } = require('./audit.service');
const ledgerService = require('./ledger.service');

function generateReference() {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now()}-${suffix}`;
}

function computeRequestHash(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function sanitizeWallet(wallet) {
  return {
    id: wallet.id,
    currency: wallet.currency,
    balance: wallet.balance,
    status: wallet.status,
  };
}

function sanitizeTransaction(tx, viewerWalletId = null) {
  const base = {
    id: tx.id,
    reference: tx.reference,
    type: tx.type,
    status: tx.status,
    amount: tx.amount,
    currency: tx.currency,
    sourceWalletId: tx.sourceWalletId,
    destinationWalletId: tx.destinationWalletId,
    idempotencyKey: tx.idempotencyKey,
    description: tx.description,
    createdAt: tx.createdAt,
  };

  // Indique au front-end si l'argent est entré ('IN') ou sorti ('OUT') pour ce wallet
  if (viewerWalletId) {
    base.directionForUser = tx.destinationWalletId === viewerWalletId ? 'IN' : 'OUT';
  }

  return base;
}

async function buildIdempotentReplayResponse(existingTx, expectedHash, userId) {
  const savedHash = existingTx.metadata?.requestHash;

  if (savedHash && savedHash !== expectedHash) {
    throw new AppError(
      'Cette Idempotency-Key a déjà été utilisée avec des paramètres différents.',
      409,
      'IDEMPOTENCY_KEY_CONFLICT'
    );
  }

  const currentWallet = await Wallet.findOne({ where: { userId } });

  return {
    transaction: sanitizeTransaction(existingTx),
    wallet: currentWallet ? sanitizeWallet(currentWallet) : null,
    idempotentReplay: true,
  };
}

async function executeIdempotentTransaction({ userId, idempotencyKey, requestHash, work }) {
  try {
    return await sequelize.transaction(async (t) => {
      const existing = await Transaction.findOne({
        where: { initiatedByUserId: userId, idempotencyKey },
        transaction: t,
      });

      if (existing) {
        return buildIdempotentReplayResponse(existing, requestHash, userId);
      }

      const result = await work(t);
      return { ...result, idempotentReplay: false };
    });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      const winner = await Transaction.findOne({
        where: { initiatedByUserId: userId, idempotencyKey },
      });
      if (winner) {
        return buildIdempotentReplayResponse(winner, requestHash, userId);
      }
    }
    throw error;
  }
}

function assertWalletActive(wallet, label = 'Le wallet') {
  if (!wallet) {
    throw new AppError(`${label} est introuvable.`, 404, 'WALLET_NOT_FOUND');
  }
  if (wallet.status !== 'active') {
    throw new AppError(`${label} est gelé.`, 403, 'WALLET_FROZEN');
  }
}

async function getMyWallet(userId) {
  const wallet = await Wallet.findOne({ where: { userId } });
  assertWalletActive(wallet);
  return { wallet: sanitizeWallet(wallet) };
}

async function deposit({ userId, amount, description = null, idempotencyKey, ipAddress }) {
  const parsedAmount = money.parsePositiveAmount(amount);
  const amountDb = money.toDbString(parsedAmount);
  const requestHash = computeRequestHash({ type: 'deposit', amount: amountDb });

  return executeIdempotentTransaction({
    userId,
    idempotencyKey,
    requestHash,
    work: async (t) => {
      const wallet = await Wallet.findOne({
        where: { userId },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      assertWalletActive(wallet);

      const newBalance = money.toDbString(money.add(wallet.balance, parsedAmount));
      wallet.balance = newBalance;
      await wallet.save({ transaction: t });

      const tx = await Transaction.create(
        {
          reference: generateReference(),
          type: 'deposit',
          status: 'completed',
          amount: amountDb,
          currency: wallet.currency,
          sourceWalletId: null,
          destinationWalletId: wallet.id,
          idempotencyKey,
          initiatedByUserId: userId,
          description,
          metadata: { requestHash },
        },
        { transaction: t }
      );

      // Enregistre la double entrée comptable dans la MÊME transaction SQL
      await ledgerService.recordDepositEntries({
        transactionId: tx.id,
        walletId: wallet.id,
        amountDb,
        balanceAfter: newBalance,
        transaction: t,
      });

      await logAudit({
        userId,
        action: 'WALLET_DEPOSIT',
        resourceType: 'Transaction',
        resourceId: tx.id,
        ipAddress,
        metadata: { amount: amountDb, reference: tx.reference },
        transaction: t,
      });

      return {
        transaction: sanitizeTransaction(tx, wallet.id),
        wallet: sanitizeWallet(wallet),
      };
    },
  });
}

async function withdraw({ userId, amount, description = null, idempotencyKey, ipAddress }) {
  const parsedAmount = money.parsePositiveAmount(amount);
  const amountDb = money.toDbString(parsedAmount);
  const requestHash = computeRequestHash({ type: 'withdraw', amount: amountDb });

  return executeIdempotentTransaction({
    userId,
    idempotencyKey,
    requestHash,
    work: async (t) => {
      const wallet = await Wallet.findOne({
        where: { userId },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      assertWalletActive(wallet);

      if (!money.isGreaterThanOrEqual(wallet.balance, parsedAmount)) {
        throw new AppError('Solde insuffisant pour effectuer ce retrait.', 400, 'INSUFFICIENT_FUNDS');
      }

      const newBalance = money.toDbString(money.subtract(wallet.balance, parsedAmount));
      wallet.balance = newBalance;
      await wallet.save({ transaction: t });

      const tx = await Transaction.create(
        {
          reference: generateReference(),
          type: 'withdraw',
          status: 'completed',
          amount: amountDb,
          currency: wallet.currency,
          sourceWalletId: wallet.id,
          destinationWalletId: null,
          idempotencyKey,
          initiatedByUserId: userId,
          description,
          metadata: { requestHash },
        },
        { transaction: t }
      );

      await ledgerService.recordWithdrawEntries({
        transactionId: tx.id,
        walletId: wallet.id,
        amountDb,
        balanceAfter: newBalance,
        transaction: t,
      });

      await logAudit({
        userId,
        action: 'WALLET_WITHDRAW',
        resourceType: 'Transaction',
        resourceId: tx.id,
        ipAddress,
        metadata: { amount: amountDb, reference: tx.reference },
        transaction: t,
      });

      return {
        transaction: sanitizeTransaction(tx, wallet.id),
        wallet: sanitizeWallet(wallet),
      };
    },
  });
}

async function transfer({ userId, recipientEmail, amount, description = null, idempotencyKey, ipAddress }) {
  const parsedAmount = money.parsePositiveAmount(amount);
  const amountDb = money.toDbString(parsedAmount);
  const requestHash = computeRequestHash({
    type: 'transfer',
    recipientEmail,
    amount: amountDb,
  });

  return executeIdempotentTransaction({
    userId,
    idempotencyKey,
    requestHash,
    work: async (t) => {
      const senderWalletMeta = await Wallet.findOne({
        where: { userId },
        attributes: ['id'],
        transaction: t,
      });
      if (!senderWalletMeta) {
        throw new AppError('Wallet expéditeur introuvable.', 404, 'WALLET_NOT_FOUND');
      }

      const recipientUser = await User.findOne({
        where: { email: recipientEmail },
        attributes: ['id', 'email'],
        transaction: t,
      });
      if (!recipientUser) {
        throw new AppError('Destinataire introuvable.', 404, 'RECIPIENT_NOT_FOUND');
      }

      const recipientWalletMeta = await Wallet.findOne({
        where: { userId: recipientUser.id },
        attributes: ['id'],
        transaction: t,
      });
      if (!recipientWalletMeta) {
        throw new AppError('Wallet destinataire introuvable.', 404, 'WALLET_NOT_FOUND');
      }

      if (senderWalletMeta.id === recipientWalletMeta.id) {
        throw new AppError(
          'Impossible de transférer de l’argent vers votre propre wallet.',
          400,
          'SELF_TRANSFER_FORBIDDEN'
        );
      }

      const sortedIds = [senderWalletMeta.id, recipientWalletMeta.id].sort();
      const firstLocked = await Wallet.findByPk(sortedIds[0], {
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      const secondLocked = await Wallet.findByPk(sortedIds[1], {
        lock: t.LOCK.UPDATE,
        transaction: t,
      });

      const sourceWallet =
        firstLocked.id === senderWalletMeta.id ? firstLocked : secondLocked;
      const destinationWallet =
        firstLocked.id === recipientWalletMeta.id ? firstLocked : secondLocked;

      assertWalletActive(sourceWallet, 'Votre wallet');
      assertWalletActive(destinationWallet, 'Le wallet destinataire');

      if (!money.isGreaterThanOrEqual(sourceWallet.balance, parsedAmount)) {
        throw new AppError('Solde insuffisant pour effectuer ce transfert.', 400, 'INSUFFICIENT_FUNDS');
      }

      const sourceNewBalance = money.toDbString(
        money.subtract(sourceWallet.balance, parsedAmount)
      );
      const destNewBalance = money.toDbString(
        money.add(destinationWallet.balance, parsedAmount)
      );

      sourceWallet.balance = sourceNewBalance;
      destinationWallet.balance = destNewBalance;

      await sourceWallet.save({ transaction: t });
      await destinationWallet.save({ transaction: t });

      const tx = await Transaction.create(
        {
          reference: generateReference(),
          type: 'transfer',
          status: 'completed',
          amount: amountDb,
          currency: sourceWallet.currency,
          sourceWalletId: sourceWallet.id,
          destinationWalletId: destinationWallet.id,
          idempotencyKey,
          initiatedByUserId: userId,
          description,
          metadata: { requestHash, recipientEmail },
        },
        { transaction: t }
      );

      await ledgerService.recordTransferEntries({
        transactionId: tx.id,
        sourceWalletId: sourceWallet.id,
        destinationWalletId: destinationWallet.id,
        amountDb,
        sourceBalanceAfter: sourceNewBalance,
        destinationBalanceAfter: destNewBalance,
        transaction: t,
      });

      await logAudit({
        userId,
        action: 'WALLET_TRANSFER',
        resourceType: 'Transaction',
        resourceId: tx.id,
        ipAddress,
        metadata: {
          amount: amountDb,
          reference: tx.reference,
          destinationWalletId: destinationWallet.id,
        },
        transaction: t,
      });

      return {
        transaction: sanitizeTransaction(tx, sourceWallet.id),
        wallet: sanitizeWallet(sourceWallet),
      };
    },
  });
}

/**
 * Retourne l'historique paginé et filtré des transactions du wallet de l'utilisateur
 * (inclut les dépôts, retraits, transferts envoyés ET transferts reçus).
 */
async function getTransactionHistory({
  userId,
  page = 1,
  limit = 10,
  type = null,
  status = null,
  direction = null,
  fromDate = null,
  toDate = null,
}) {
  const wallet = await Wallet.findOne({ where: { userId } });
  if (!wallet) {
    throw new AppError('Wallet introuvable.', 404, 'WALLET_NOT_FOUND');
  }

  const where = {};

  // Direction IN = crédit reçu sur ce wallet ; OUT = débit parti de ce wallet
  if (direction === 'in') {
    where.destinationWalletId = wallet.id;
  } else if (direction === 'out') {
    where.sourceWalletId = wallet.id;
  } else {
    where[Op.or] = [
      { sourceWalletId: wallet.id },
      { destinationWalletId: wallet.id },
    ];
  }

  if (type) where.type = type;
  if (status) where.status = status;

  if (fromDate || toDate) {
    where.createdAt = {};
    if (fromDate) where.createdAt[Op.gte] = fromDate;
    if (toDate) where.createdAt[Op.lte] = toDate;
  }

  const offset = (page - 1) * limit;

  const { count, rows } = await Transaction.findAndCountAll({
    where,
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
  });

  return {
    items: rows.map((tx) => sanitizeTransaction(tx, wallet.id)),
    pagination: {
      page,
      limit,
      totalItems: count,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    },
  };
}

/**
 * Retourne les écritures du grand livre (DEBIT/CREDIT) appartenant au wallet de l'utilisateur.
 */
async function getLedgerEntries({ userId, page = 1, limit = 10 }) {
  const wallet = await Wallet.findOne({ where: { userId } });
  if (!wallet) {
    throw new AppError('Wallet introuvable.', 404, 'WALLET_NOT_FOUND');
  }

  const offset = (page - 1) * limit;

  const { count, rows } = await LedgerEntry.findAndCountAll({
    where: { walletId: wallet.id },
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
  });

  return {
    items: rows.map((entry) => ({
      id: entry.id,
      transactionId: entry.transactionId,
      direction: entry.direction,
      amount: entry.amount,
      balanceAfter: entry.balanceAfter,
      createdAt: entry.createdAt,
    })),
    pagination: {
      page,
      limit,
      totalItems: count,
      totalPages: Math.max(1, Math.ceil(count / limit)),
    },
  };
}

module.exports = {
  getMyWallet,
  deposit,
  withdraw,
  transfer,
  getTransactionHistory,
  getLedgerEntries,
};