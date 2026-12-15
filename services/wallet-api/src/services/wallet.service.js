const crypto = require('node:crypto');
const { sequelize, User, Wallet, Transaction } = require('../models');
const money = require('../utils/money');
const AppError = require('../utils/AppError');
const { logAudit } = require('./audit.service');

/**
 * Generates a readable, unique business reference (e.g., TXN-1765474920123-A4F9C21B).
 */
function generateReference() {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now()}-${suffix}`;
}

/**
 * Computes a deterministic fingerprint for the requested operation.
 * Detects when a client reuses an Idempotency-Key with a different amount
 * or recipient (forbidden case -> 409).
 */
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

function sanitizeTransaction(tx) {
  return {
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
}

/**
 * Handles the case where a transaction with the same Idempotency-Key already exists for this user.
 */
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

/**
 * Wraps every financial operation in an atomic SQL transaction with idempotency-key handling
 * (including when two identical requests arrive in the same millisecond).
 */
async function executeIdempotentTransaction({ userId, idempotencyKey, requestHash, work }) {
  try {
    return await sequelize.transaction(async (t) => {
      // 1. Check whether the key already exists in the current transaction
      const existing = await Transaction.findOne({
        where: { initiatedByUserId: userId, idempotencyKey },
        transaction: t,
      });

      if (existing) {
        return buildIdempotentReplayResponse(existing, requestHash, userId);
      }

      // 2. Execute the atomic financial operation
      const result = await work(t);
      return { ...result, idempotentReplay: false };
    });
  } catch (error) {
    // Safety net for simultaneous double-click requests: if two requests pass
    // findOne at the same time, the PostgreSQL unique index blocks the second (23505).
    // We then reload the winning transaction already committed by the first request.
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

/**
 * Returns the connected user's wallet.
 */
async function getMyWallet(userId) {
  const wallet = await Wallet.findOne({ where: { userId } });
  assertWalletActive(wallet);
  return { wallet: sanitizeWallet(wallet) };
}

/**
 * Deposits money into the connected user's wallet.
 */
async function deposit({ userId, amount, description = null, idempotencyKey, ipAddress }) {
  const parsedAmount = money.parsePositiveAmount(amount);
  const amountDb = money.toDbString(parsedAmount);
  const requestHash = computeRequestHash({ type: 'deposit', amount: amountDb });

  return executeIdempotentTransaction({
    userId,
    idempotencyKey,
    requestHash,
    work: async (t) => {
      // IMPORTANT: use a pessimistic FOR UPDATE lock without "include"
      // (PostgreSQL forbids FOR UPDATE with a LEFT OUTER JOIN).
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
        transaction: sanitizeTransaction(tx),
        wallet: sanitizeWallet(wallet),
      };
    },
  });
}

/**
 * Withdraws money from the connected user's wallet.
 */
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
        transaction: sanitizeTransaction(tx),
        wallet: sanitizeWallet(wallet),
      };
    },
  });
}

/**
 * Performs an atomic transfer between the connected user's wallet and a recipient's wallet.
 * Uses ascending UUID lock ordering to prevent deadlocks.
 */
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
      // 1. Find both wallet IDs without acquiring locks yet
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

      // 2. ANTI-DEADLOCK: always sort the two UUIDs in ascending alphabetical order
      // before acquiring FOR UPDATE locks. If Alice pays Bob while Bob pays Alice,
      // both transactions lock in the SAME order -> zero deadlocks.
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

      // 3. Verify the balance AFTER acquiring the lock (prevents double-spend races)
      if (!money.isGreaterThanOrEqual(sourceWallet.balance, parsedAmount)) {
        throw new AppError('Solde insuffisant pour effectuer ce transfert.', 400, 'INSUFFICIENT_FUNDS');
      }

      // 4. Update both balances in the same atomic transaction
      sourceWallet.balance = money.toDbString(money.subtract(sourceWallet.balance, parsedAmount));
      destinationWallet.balance = money.toDbString(
        money.add(destinationWallet.balance, parsedAmount)
      );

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
        transaction: sanitizeTransaction(tx),
        wallet: sanitizeWallet(sourceWallet),
      };
    },
  });
}

module.exports = {
  getMyWallet,
  deposit,
  withdraw,
  transfer,
};