const express = require('express');
const authenticate = require('../middlewares/authenticate');
const walletService = require('../services/wallet.service');
const {
  validateIdempotencyKey,
  validateDescription,
  validateTransferInput,
} = require('../utils/validators');

const router = express.Router();

// All /api/wallet routes require a valid access token
router.use(authenticate);

// GET /api/wallet -> retrieve the user's own wallet and balance
router.get('/', async (req, res) => {
  const result = await walletService.getMyWallet(req.user.id);
  return res.status(200).json(result);
});

// POST /api/wallet/deposit -> deposit (201 on creation, 200 for an idempotent replay)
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

// POST /api/wallet/withdraw -> withdrawal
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

// POST /api/wallet/transfer -> transfer to another user by email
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