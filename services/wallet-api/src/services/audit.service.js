const { AuditLog } = require('../models');

/**
 * Records a sensitive event in the audit_logs table.
 * May participate in an existing SQL transaction (the `transaction` option).
 */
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

module.exports = { logAudit };