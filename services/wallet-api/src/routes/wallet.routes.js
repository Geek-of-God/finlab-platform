const express = require('express');
const authenticate = require('../middlewares/authenticate');
const walletService = require('../services/wallet.service');
const {
  validateIdempotencyKey,
  validateDescription,
  validateTransferInput,
  validateHistoryQuery,
} = require('../utils/validators');

const router = express.Router();

router.use(authenticate);

router.get('/', async (req, res) => {
  const result = await walletService.getMyWallet(req.user.id);
  return res.status(200).json(result);
});

// GET /api/wallet/transactions?type=transfer&direction=in&page=1&limit=10
router.get('/transactions', async (req, res) => {
  const filters = validateHistoryQuery(req.query);
  const result = await walletService.getTransactionHistory({
    userId: req.user.id,
    ...filters,
  });
  return res.status(200).json(result);
});

// GET /api/wallet/ledger?page=1&limit=10
router.get('/ledger', async (req, res) => {
  const { page, limit } = validateHistoryQuery(req.query);
  const result = await walletService.getLedgerEntries({
    userId: req.user.id,
    page,
    limit,
  });
  return res.status(200).json(result);
});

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

  return res.status(result.idempotentReplay ? 200 : 201).json(result);
});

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

  return res.status(result.idempotentReplay ? 200 : 201).json(result);
});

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

  return res.status(result.idempotentReplay ? 200 : 201).json(result);
});

module.exports = router;