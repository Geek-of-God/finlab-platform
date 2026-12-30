const express = require('express');
const bcrypt = require('bcryptjs');
const { UniqueConstraintError } = require('sequelize');
const { MomoAccount, ALLOWED_OPERATORS } = require('../models');
const { env } = require('../config/env');

const router = express.Router();

// Cleans a phone number (removes spaces/hyphens) and verifies that it contains 8 to 15 digits
function normalizePhone(raw) {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '');
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null;
  return cleaned;
}

// Verifies that the PIN code consists of exactly 4 digits
function isValidPin(pin) {
  return /^\d{4}$/.test(String(pin || ''));
}

// GET /api/momo/accounts — Lists the current user's Mobile Money accounts
router.get('/accounts', async (req, res) => {
  const accounts = await MomoAccount.findAll({
    where: { userId: req.user.id },
    order: [['createdAt', 'DESC']],
  });

  return res.status(200).json({ items: accounts });
});

// POST /api/momo/accounts — Links a new Mobile Money account (with a hashed PIN)
router.post('/accounts', async (req, res) => {
  const { operator, phoneNumber, accountName, pin } = req.body || {};

  if (!ALLOWED_OPERATORS.includes(operator)) {
    return res.status(400).json({
      error: 'INVALID_OPERATOR',
      message: `Opérateur invalide. Valeurs autorisées : ${ALLOWED_OPERATORS.join(', ')}.`,
    });
  }

  const normalizedPhone = normalizePhone(phoneNumber);
  if (!normalizedPhone) {
    return res.status(400).json({
      error: 'INVALID_PHONE_NUMBER',
      message: 'Numéro de téléphone invalide (8 à 15 chiffres attendus).',
    });
  }

  if (!accountName || String(accountName).trim().length < 2) {
    return res.status(400).json({
      error: 'INVALID_ACCOUNT_NAME',
      message: 'Le nom du titulaire est obligatoire (2 caractères minimum).',
    });
  }

  if (!isValidPin(pin)) {
    return res.status(400).json({
      error: 'INVALID_PIN',
      message: 'Le code PIN doit contenir exactement 4 chiffres.',
    });
  }

  const pinHash = await bcrypt.hash(String(pin), env.bcryptRounds);

  try {
    const created = await MomoAccount.create({
      userId: req.user.id,
      operator,
      phoneNumber: normalizedPhone,
      accountName: String(accountName).trim(),
      pinHash,
    });

    // Reload with the defaultScope to ensure pinHash never leaves the model
    const safeAccount = await MomoAccount.findByPk(created.id);
    return res.status(201).json({ account: safeAccount });
  } catch (err) {
    if (err instanceof UniqueConstraintError) {
      return res.status(409).json({
        error: 'MOMO_ACCOUNT_EXISTS',
        message: 'Ce compte Mobile Money est déjà lié à votre profil.',
      });
    }
    throw err;
  }
});

// POST /api/momo/accounts/:id/verify-pin — Verifies the PIN for an account belonging to the user
router.post('/accounts/:id/verify-pin', async (req, res) => {
  const { pin } = req.body || {};

  if (!isValidPin(pin)) {
    return res.status(400).json({
      error: 'INVALID_PIN',
      message: 'Le code PIN doit contenir exactement 4 chiffres.',
    });
  }

  // Use the explicit withPin scope here only to compare the hash
  const account = await MomoAccount.scope('withPin').findOne({
    where: { id: req.params.id, userId: req.user.id },
  });

  if (!account) {
    return res.status(404).json({
      error: 'MOMO_ACCOUNT_NOT_FOUND',
      message: 'Compte Mobile Money introuvable.',
    });
  }

  const isMatch = await bcrypt.compare(String(pin), account.pinHash);
  if (!isMatch) {
    return res.status(401).json({
      error: 'WRONG_PIN',
      message: 'Code PIN incorrect.',
    });
  }

  return res.status(200).json({ valid: true, accountId: account.id });
});

// DELETE /api/momo/accounts/:id — Deletes a Mobile Money account belonging to the current user
router.delete('/accounts/:id', async (req, res) => {
  const deletedCount = await MomoAccount.destroy({
    where: { id: req.params.id, userId: req.user.id },
  });

  if (!deletedCount) {
    return res.status(404).json({
      error: 'MOMO_ACCOUNT_NOT_FOUND',
      message: 'Compte Mobile Money introuvable.',
    });
  }

  return res.status(200).json({ deleted: true });
});

module.exports = router;