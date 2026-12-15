const { AuditLog } = require('../models');

async function logAudit({
  userId = null,
  action,
  resourceType = null,
  resourceId = null,
  ipAddress = null,
  metadata = null,
  transaction = undefined,
}) {
  return AuditLog.create(
    {
      userId,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      ipAddress,
      metadata,
    },
    { transaction }
  );
}

/**
 * Retourne les journaux d'audit paginés et filtrables (réservé à l'admin).
 */
async function getAuditLogs({ page = 1, limit = 20, action = null, userId = null } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const offset = (safePage - 1) * safeLimit;

  const where = {};
  if (action) where.action = String(action).trim();
  if (userId) where.userId = String(userId).trim();

  const { count, rows } = await AuditLog.findAndCountAll({
    where,
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: safeLimit,
    offset,
  });

  return {
    items: rows,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems: count,
      totalPages: Math.max(1, Math.ceil(count / safeLimit)),
    },
  };
}

module.exports = { logAudit, getAuditLogs };