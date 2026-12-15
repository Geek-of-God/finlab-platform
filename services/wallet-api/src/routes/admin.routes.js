const express = require('express');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { runReconciliation } = require('../services/reconciliation.service');
const { getAuditLogs } = require('../services/audit.service');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

// POST /api/admin/reconciliation/run -> lance la réconciliation à la demande
router.post('/reconciliation/run', async (req, res) => {
  const report = await runReconciliation({
    triggeredByUserId: req.user.id,
    ipAddress: req.ip,
  });
  return res.status(200).json(report);
});

// GET /api/admin/audit-logs?action=AUTH_LOGIN_FAILED&page=1&limit=20
router.get('/audit-logs', async (req, res) => {
  const logs = await getAuditLogs({
    page: req.query.page,
    limit: req.query.limit,
    action: req.query.action,
    userId: req.query.userId,
  });
  return res.status(200).json(logs);
});

module.exports = router;