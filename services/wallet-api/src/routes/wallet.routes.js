const express = require('express');
const authenticate = require('../middlewares/authenticate');
const walletService = require('../services/wallet.service');
const {
  validateIdempotencyKey,
  validateDescription,
  validateTransferInput,
} = require('../utils/validators');

const router = express.Router();

// Toutes les routes /api/wallet exigent un accessToken valide
router.use(authenticate);

// GET /api/wallet -> consulte son propre wallet et son solde
router.get('/', async (req, res) => {
  const result = await walletService.getMyWallet(req.user.id);
  return res.status(200).json(result);
});

// POST /api/wallet/deposit -> dépôt (201 à la création, 200 en cas de rejeu idempotent)
router.post('/deposit', async (req, res) => {
  const idempotencyKey = validateIdempotencyKey(req.get('Idempotency-Key'));
  const description = validateDescription(req.body?.description);

  const result = await walletService.deposit({
    userId: req.user.id,
    amount: req.body?.amount,
    description,
    idempotencyKey,
    ipAddress: req.ip,
  });

  const status = result.idempotentReplay ? 200 : 201;
  return res.status(status).json(result);
});

// POST /api/wallet/withdraw -> retrait
router.post('/withdraw', async (req, res) => {
  const idempotencyKey = validateIdempotencyKey(req.get('Idempotency-Key'));
  const description = validateDescription(req.body?.description);

  const result = await walletService.withdraw({
    userId: req.user.id,
    amount: req.body?.amount,
    description,
    idempotencyKey,
    ipAddress: req.ip,
  });

  const status = result.idempotentReplay ? 200 : 201;
  return res.status(status).json(result);
});

// POST /api/wallet/transfer -> transfert vers un autre utilisateur par email
router.post('/transfer', async (req, res) => {
  const idempotencyKey = validateIdempotencyKey(req.get('Idempotency-Key'));
  const { recipientEmail, description } = validateTransferInput(req.body);

  const result = await walletService.transfer({
    userId: req.user.id,
    recipientEmail,
    amount: req.body?.amount,
    description,
    idempotencyKey,
    ipAddress: req.ip,
  });

  const status = result.idempotentReplay ? 200 : 201;
  return res.status(status).json(result);
});

module.exports = router;