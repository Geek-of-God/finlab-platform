const express = require('express');
const bcrypt = require('bcryptjs');
const { UniqueConstraintError } = require('sequelize');
const { MomoAccount, ALLOWED_OPERATORS } = require('../models');
const { env } = require('../config/env');

const router = express.Router();

// Nettoie un numéro (retire espaces/tirets) et vérifie qu'il contient 8 à 15 chiffres
function normalizePhone(raw) {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '');
  if (!/^\+?\d{8,15}$/.test(cleaned)) return null;
  return cleaned;
}

// Vérifie que le code PIN est composé exactement de 4 chiffres
function isValidPin(pin) {
  return /^\d{4}$/.test(String(pin || ''));
}

// GET /api/momo/accounts — Liste les comptes Mobile Money de l'utilisateur courant
router.get('/accounts', async (req, res) => {
  const accounts = await MomoAccount.findAll({
    where: { userId: req.user.id },
    order: [['createdAt', 'DESC']],
  });

  return res.status(200).json({ items: accounts });
});

// POST /api/momo/accounts — Lie un nouveau compte Mobile Money (avec PIN haché)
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

    // Rechargement avec le defaultScope pour garantir que pinHash ne sort jamais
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

// POST /api/momo/accounts/:id/verify-pin — Vérifie le code PIN d'un compte appartenant à l'utilisateur
router.post('/accounts/:id/verify-pin', async (req, res) => {
  const { pin } = req.body || {};

  if (!isValidPin(pin)) {
    return res.status(400).json({
      error: 'INVALID_PIN',
      message: 'Le code PIN doit contenir exactement 4 chiffres.',
    });
  }

  // Utilise le scope explicite withPin uniquement ici pour comparer le hash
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

// DELETE /api/momo/accounts/:id — Supprime un compte Mobile Money de l'utilisateur courant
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