const crypto = require('node:crypto');
const { sequelize, User, Wallet, Transaction } = require('../models');
const money = require('../utils/money');
const AppError = require('../utils/AppError');
const { logAudit } = require('./audit.service');

/**
 * Génère une référence métier lisible et unique (ex: TXN-1765474920123-A4F9C21B).
 */
function generateReference() {
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now()}-${suffix}`;
}

/**
 * Calcule une empreinte déterministe de l'opération demandée.
 * Permet de détecter si un client réutilise une même Idempotency-Key
 * avec un montant ou un destinataire différent (cas interdit -> 409).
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
 * Gère le cas où une transaction avec la même Idempotency-Key existe déjà pour cet utilisateur.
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
 * Enveloppe toute opération financière dans une transaction SQL atomique avec gestion
 * de la clé d'idempotence (y compris si deux requêtes identiques arrivent à la même milliseconde).
 */
async function executeIdempotentTransaction({ userId, idempotencyKey, requestHash, work }) {
  try {
    return await sequelize.transaction(async (t) => {
      // 1. Vérifie si la clé existe déjà dans la transaction courante
      const existing = await Transaction.findOne({
        where: { initiatedByUserId: userId, idempotencyKey },
        transaction: t,
      });

      if (existing) {
        return buildIdempotentReplayResponse(existing, requestHash, userId);
      }

      // 2. Exécute le mouvement financier atomique
      const result = await work(t);
      return { ...result, idempotentReplay: false };
    });
  } catch (error) {
    // Filet de sécurité en cas de double-clic simultané : si deux requêtes passent
    // le findOne en même temps, l'index unique PostgreSQL bloque la seconde (23505).
    // On relit alors la transaction gagnante déjà validée par la première requête.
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
 * Retourne le wallet de l'utilisateur connecté.
 */
async function getMyWallet(userId) {
  const wallet = await Wallet.findOne({ where: { userId } });
  assertWalletActive(wallet);
  return { wallet: sanitizeWallet(wallet) };
}

/**
 * Dépôt d'argent sur le wallet de l'utilisateur connecté.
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
      // IMPORTANT : verrou pessimiste FOR UPDATE sans "include"
      // (PostgreSQL interdit FOR UPDATE avec un LEFT OUTER JOIN).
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
 * Retrait d'argent depuis le wallet de l'utilisateur connecté.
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
 * Transfert atomique entre le wallet de l'utilisateur connecté et celui d'un destinataire.
 * Utilise un verrouillage par ordre croissant d'UUID pour prévenir tout deadlock.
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
      // 1. Repère les IDs des deux wallets sans encore poser de verrou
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

      // 2. ANTI-DEADLOCK : on trie toujours les 2 UUID par ordre alphabétique croissant
      // avant de poser les verrous FOR UPDATE. Ainsi, si Alice paie Bob pendant que Bob
      // paie Alice, les deux transactions verrouillent dans le MÊME ordre -> zéro deadlock !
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

      // 3. Vérifie le solde APRES avoir posé le verrou (empêche la race condition de double dépense)
      if (!money.isGreaterThanOrEqual(sourceWallet.balance, parsedAmount)) {
        throw new AppError('Solde insuffisant pour effectuer ce transfert.', 400, 'INSUFFICIENT_FUNDS');
      }

      // 4. Met à jour les deux soldes dans la même transaction atomique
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