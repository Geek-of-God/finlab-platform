const express = require('express');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { runReconciliation } = require('../services/reconciliation.service');

const router = express.Router();

// Toutes les routes /api/admin exigent d'être authentifié ET d'avoir le rôle 'admin'
router.use(authenticate, requireRole('admin'));

// POST /api/admin/reconciliation/run -> déclenche la réconciliation manuellement
router.post('/reconciliation/run', async (req, res) => {
  const report = await runReconciliation({
    triggeredByUserId: req.user.id,
    ipAddress: req.ip,
  });
  return res.status(200).json(report);
});

module.exports = router;