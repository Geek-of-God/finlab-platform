const { AuditLog } = require('../models');

/**
 * Enregistre un événement sensible dans la table audit_logs.
 * Peut participer à une transaction SQL existante (option `transaction`).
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